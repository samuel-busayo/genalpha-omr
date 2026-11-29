import fs from "fs";
import path from "path";

export type OmrInstallerTarget = "android" | "ios" | "windows-exe" | "windows-msi";

export interface OmrInstallerArtifact {
  target: OmrInstallerTarget;
  label: string;
  platform: "Android" | "iOS" | "Windows";
  archOrExt: string;
  description: string;
  fileName: string;
  mimeType: string;
  available: boolean;
  sizeBytes: number | null;
  sizeLabel: string;
  downloadUrl: string;
  externalUrl: string | null;
}

export interface OmrAppReleaseInfo {
  version: string;
  appName: string;
  releaseNotes: string;
  pubDate: string;
  artifacts: OmrInstallerArtifact[];
  downloads: {
    android: string;
    ios: string;
    "windows-exe": string;
    "windows-msi": string;
    windowsExe: string;
    windowsMsi: string;
  };
}

interface TargetConfig {
  target: OmrInstallerTarget;
  label: string;
  platform: "Android" | "iOS" | "Windows";
  archOrExt: string;
  description: string;
  mimeType: string;
  envOverrideKey: string;
  defaultFileName: (version: string) => string;
  candidateFilePatterns: RegExp[];
}

const BUNDLED_OMR_VERSION = "0.1.3";
const BUNDLED_STATIC_SIZES: Partial<Record<OmrInstallerTarget, number>> = {
  android: 61053356,
  "windows-exe": 7482078,
  "windows-msi": 9338880,
};
const DEFAULT_RELEASE_NOTES =
  process.env.OMR_APP_RELEASE_NOTES ||
  "GenAlpha OMR v0.1.3: Upgraded GenAlpha OMR brand logo & adaptive icons across web, Windows, and Android; unified single-QR (GA3) v2 A4 OMR sheets with cleaner white answer grid, minutes-only duration, integrated exam title metadata, and full legacy sheet compatibility; significantly stronger real-world OMR fiducial lock & upside-down QR recovery; CamScanner-style 4-corner crop, lossless 90° rotate & live filter preview (Auto Enhance / No Shadow / High Contrast) across camera and batch gallery uploads; in-app update checks for signed-in Admins & Directors; native streaming installer downloads fixing the blank inbuilt browser; and responsive mobile OMR sheet preview.";

const TARGET_CONFIGS: TargetConfig[] = [
  {
    target: "android",
    label: "Android Mobile App",
    platform: "Android",
    archOrExt: "Android APK",
    description:
      "Install on Android phones and tablets (Android 8.0+) for offline and online camera sheet scanning.",
    mimeType: "application/vnd.android.package-archive",
    envOverrideKey: "OMR_INSTALLER_ANDROID_URL",
    defaultFileName: (v) => `omrtech-android-${v}.apk`,
    candidateFilePatterns: [
      /omrtech.*android.*\.apk$/i,
      /genalpha.*omr.*\.apk$/i,
      /app-universal-release\.apk$/i,
      /app-release\.apk$/i,
      /app-universal-debug\.apk$/i,
      /\.apk$/i,
    ],
  },
  {
    target: "windows-exe",
    label: "Windows Desktop (.exe Setup)",
    platform: "Windows",
    archOrExt: "Windows 10/11 (.EXE)",
    description:
      "Standard Windows installer (.exe). Lists connected USB & wireless cameras, grades uploaded single or multiple sheet images, and manages its own updates.",
    mimeType: "application/vnd.microsoft.portable-executable",
    envOverrideKey: "OMR_INSTALLER_WINDOWS_EXE_URL",
    defaultFileName: (v) => `omrtech-windows-${v}-x64-setup.exe`,
    candidateFilePatterns: [
      /omrtech.*windows.*\.exe$/i,
      /genalpha.*omr.*setup\.exe$/i,
      /genalpha.*omr.*\.exe$/i,
      /\.exe$/i,
    ],
  },
  {
    target: "windows-msi",
    label: "Windows Installer (.msi)",
    platform: "Windows",
    archOrExt: "Windows IT Package (.MSI)",
    description:
      "Microsoft Windows Installer (.msi) built for school IT lab deployment and Group Policy rollout, with dedicated desktop update checks.",
    mimeType: "application/x-msi",
    envOverrideKey: "OMR_INSTALLER_WINDOWS_MSI_URL",
    defaultFileName: (v) => `omrtech-windows-${v}-x64.msi`,
    candidateFilePatterns: [
      /omrtech.*windows.*\.msi$/i,
      /genalpha.*omr.*\.msi$/i,
      /\.msi$/i,
    ],
  },
  {
    target: "ios",
    label: "iOS Mobile App",
    platform: "iOS",
    archOrExt: "iPhone & iPad",
    description:
      "Install on iPhone and iPad devices (iOS 14+) for mobile camera bubble-sheet marking and sync.",
    mimeType: "application/octet-stream",
    envOverrideKey: "OMR_INSTALLER_IOS_URL",
    defaultFileName: (v) => `genalpha-omr-ios-${v}.ipa`,
    candidateFilePatterns: [/genalpha.*omr.*\.ipa$/i, /\.ipa$/i],
  },
];

function getDownloadDirectories(): string[] {
  // On Vercel serverless functions, large binaries are excluded from the lambda
  // bundle and served via external URLs or /public/downloads static CDN.
  // Skipping dynamic cwd traversal prevents Next.js NFT from tracing the monorepo.
  if (process.env.VERCEL) {
    return [];
  }
  const rootDir = process.env["INIT_CWD"] || "";
  if (!rootDir) return [];
  const candidates = [
    path.join(/*turbopackIgnore: true*/ rootDir, "public", "downloads"),
    path.join(/*turbopackIgnore: true*/ rootDir, "apps", "web", "public", "downloads"),
  ];
  const unique: string[] = [];
  for (const dir of candidates) {
    if (!unique.includes(dir) && fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      unique.push(dir);
    }
  }
  return unique;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function getEffectiveVersion(): string {
  const envVer = (process.env.OMR_APP_VERSION || "").trim();
  if (envVer && compareSemver(envVer, BUNDLED_OMR_VERSION) > 0) {
    return envVer;
  }
  return BUNDLED_OMR_VERSION;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "Ready when published";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

interface LocatedArtifactFile {
  filePath: string | null;
  fileName: string;
  sizeBytes: number | null;
  externalUrl: string | null;
}

function getExternalEnvUrl(config: TargetConfig): string | null {
  const primary = process.env[config.envOverrideKey]?.trim();
  if (primary) return primary;

  if (config.target === "ios") {
    const appStoreFallback =
      process.env.OMR_IOS_APP_STORE_URL?.trim() ||
      process.env.OMR_APP_STORE_URL?.trim();
    if (appStoreFallback) return appStoreFallback;
  }

  return null;
}

function locateTargetArtifact(config: TargetConfig, version: string): LocatedArtifactFile {
  const externalUrl = getExternalEnvUrl(config);
  const expectedName = config.defaultFileName(version);
  const dirs = getDownloadDirectories();

  const matches: Array<{ filePath: string; fileName: string; mtimeMs: number; size: number }> = [];

  for (const fullDir of dirs) {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(/*turbopackIgnore: true*/ fullDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (config.candidateFilePatterns.some((re) => re.test(entry.name))) {
        const fullPath = path.join(/*turbopackIgnore: true*/ fullDir, entry.name);
        try {
          const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath);
          if (stat.size > 0) {
            matches.push({
              filePath: fullPath,
              fileName: entry.name,
              mtimeMs: stat.mtimeMs,
              size: stat.size,
            });
          }
        } catch {
          // Skip unreadable entry
        }
      }
    }
  }

  if (matches.length > 0) {
    matches.sort((a, b) => {
      const aPreferred = a.fileName.toLowerCase() === expectedName.toLowerCase() ? 1 : 0;
      const bPreferred = b.fileName.toLowerCase() === expectedName.toLowerCase() ? 1 : 0;
      if (aPreferred !== bPreferred) return bPreferred - aPreferred;
      const aExact = a.fileName.toLowerCase().includes("omrtech") ? 1 : 0;
      const bExact = b.fileName.toLowerCase().includes("omrtech") ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return b.mtimeMs - a.mtimeMs;
    });
    const best = matches[0]!;
    return {
      filePath: best.filePath,
      fileName: best.fileName,
      sizeBytes: best.size,
      externalUrl: externalUrl || null,
    };
  }

  return {
    filePath: null,
    fileName: expectedName,
    sizeBytes: null,
    externalUrl: externalUrl || null,
  };
}

function getBundledSizeBytes(target: OmrInstallerTarget): number | null {
  const size = BUNDLED_STATIC_SIZES[target] ?? 0;
  return size > 0 ? size : null;
}

/**
 * Resolves a mobile or Windows desktop installer binary or public /downloads/* path.
 */
export function resolveOmrInstallerBinary(
  rawTarget: string
): {
  target: OmrInstallerTarget;
  filePath: string | null;
  publicPath: string | null;
  fileName: string;
  mimeType: string;
  externalUrl: string | null;
  sizeBytes: number | null;
} | null {
  const normalized = (rawTarget || "").toLowerCase().trim();
  const mapped: OmrInstallerTarget | null =
    normalized === "android" || normalized === "apk"
      ? "android"
      : normalized === "ios" || normalized === "ipa"
        ? "ios"
        : normalized === "windows-exe" ||
            normalized === "exe" ||
            normalized === "win-exe" ||
            normalized === "windows"
          ? "windows-exe"
          : normalized === "windows-msi" ||
              normalized === "msi" ||
              normalized === "win-msi"
            ? "windows-msi"
            : null;

  if (!mapped) return null;

  const cfg = TARGET_CONFIGS.find((c) => c.target === mapped);
  if (!cfg) return null;

  const version = getEffectiveVersion();
  const located = locateTargetArtifact(cfg, version);
  const bundledSize = getBundledSizeBytes(cfg.target);
  const hasStaticDownload = Boolean(located.filePath || bundledSize);
  const publicPath = hasStaticDownload ? `/downloads/${located.fileName}` : null;

  return {
    target: cfg.target,
    filePath: located.filePath,
    publicPath,
    fileName: located.fileName,
    mimeType: cfg.mimeType,
    externalUrl: hasStaticDownload ? null : located.externalUrl,
    sizeBytes: located.sizeBytes ?? bundledSize,
  };
}

export function getOmrAppReleaseInfo(baseOrigin?: string): OmrAppReleaseInfo {
  const version = getEffectiveVersion();
  const cleanOrigin = (baseOrigin || "").replace(/\/+$/, "");

  const artifacts: OmrInstallerArtifact[] = TARGET_CONFIGS.map((cfg) => {
    const located = locateTargetArtifact(cfg, version);
    const bundledSize = getBundledSizeBytes(cfg.target);
    const hasStaticDownload = Boolean(located.filePath || bundledSize);
    const publicPath = hasStaticDownload ? `/downloads/${located.fileName}` : null;
    const effectiveExternalUrl = hasStaticDownload ? null : located.externalUrl;
    const available = Boolean(publicPath || located.filePath || effectiveExternalUrl);
    const sizeBytes = located.sizeBytes ?? bundledSize;

    const resolvedDownloadUrl = publicPath
      ? cleanOrigin
        ? `${cleanOrigin}${publicPath}`
        : publicPath
      : effectiveExternalUrl
        ? effectiveExternalUrl
        : cleanOrigin
          ? `${cleanOrigin}/api/omr/download/${cfg.target}`
          : `/api/omr/download/${cfg.target}`;

    return {
      target: cfg.target,
      label: cfg.label,
      platform: cfg.platform,
      archOrExt: cfg.archOrExt,
      description: cfg.description,
      fileName: located.fileName,
      mimeType: cfg.mimeType,
      available,
      sizeBytes,
      sizeLabel: available
        ? sizeBytes
          ? formatBytes(sizeBytes)
          : "External Download"
        : "Not yet published",
      downloadUrl: resolvedDownloadUrl,
      externalUrl: effectiveExternalUrl,
    };
  });

  const urlByTarget = (t: OmrInstallerTarget) =>
    artifacts.find((a) => a.target === t)?.downloadUrl ||
    (cleanOrigin ? `${cleanOrigin}/api/omr/download/${t}` : `/api/omr/download/${t}`);

  const windowsExeUrl = urlByTarget("windows-exe");
  const windowsMsiUrl = urlByTarget("windows-msi");

  return {
    version,
    appName: "GenAlpha OMR App",
    releaseNotes: DEFAULT_RELEASE_NOTES,
    pubDate: new Date().toISOString(),
    artifacts,
    downloads: {
      android: urlByTarget("android"),
      ios: urlByTarget("ios"),
      "windows-exe": windowsExeUrl,
      "windows-msi": windowsMsiUrl,
      windowsExe: windowsExeUrl,
      windowsMsi: windowsMsiUrl,
    },
  };
}
