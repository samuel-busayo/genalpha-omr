import fs from "fs";
import path from "path";

export type OmrInstallerTarget = "android" | "ios";

export interface OmrInstallerArtifact {
  target: OmrInstallerTarget;
  label: string;
  platform: "Android" | "iOS";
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
  };
}

interface TargetConfig {
  target: OmrInstallerTarget;
  label: string;
  platform: "Android" | "iOS";
  archOrExt: string;
  description: string;
  mimeType: string;
  envOverrideKey: string;
  defaultFileName: (version: string) => string;
  candidateRelativeDirs: string[];
  candidateFilePatterns: RegExp[];
}

const DEFAULT_OMR_VERSION = process.env.OMR_APP_VERSION || "0.0.3";
const DEFAULT_RELEASE_NOTES =
  process.env.OMR_APP_RELEASE_NOTES ||
  "GenAlpha OMR Mobile App v0.0.3: Fixes automatic QR/Code-128 candidate identification, adds user-gated 'Proceed Scan to Grade' camera capture, adds per-question Correct/Wrong/Blank cross-check analysis, and fixes portal result upload payloads (batchId, examId, items[]).";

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
    defaultFileName: (v) => `genalpha-omr-android-${v}.apk`,
    candidateRelativeDirs: [
      "public/downloads",
      "apps/web/public/downloads",
      "apps/omr-app/src-tauri/gen/android/app/build/outputs/apk/universal/release",
      "apps/omr-app/src-tauri/gen/android/app/build/outputs/apk/release",
      "apps/omr-app/src-tauri/gen/android/app/build/outputs/apk/universal/debug",
      "apps/omr-app/src-tauri/gen/android/app/build/outputs/apk/debug",
    ],
    candidateFilePatterns: [
      /genalpha.*omr.*\.apk$/i,
      /app-universal-release\.apk$/i,
      /app-release\.apk$/i,
      /app-universal-debug\.apk$/i,
      /\.apk$/i,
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
    candidateRelativeDirs: [
      "public/downloads",
      "apps/web/public/downloads",
      "apps/omr-app/src-tauri/gen/apple/build",
    ],
    candidateFilePatterns: [/genalpha.*omr.*\.ipa$/i, /\.ipa$/i],
  },
];

function getWorkspaceSearchRoots(): string[] {
  const cwd = process.cwd();
  const candidates = [cwd, path.resolve(cwd, ".."), path.resolve(cwd, "../..")];
  const unique: string[] = [];
  for (const dir of candidates) {
    if (!unique.includes(dir) && fs.existsSync(dir)) {
      unique.push(dir);
    }
  }
  return unique;
}

function readPackageJsonVersion(): string | null {
  for (const root of getWorkspaceSearchRoots()) {
    const pkgPaths = [
      path.join(root, "apps", "omr-app", "package.json"),
      path.join(root, "package.json"),
    ];
    for (const p of pkgPaths) {
      if (fs.existsSync(p)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
          if (parsed?.name?.includes("omr") && typeof parsed?.version === "string") {
            return parsed.version;
          }
        } catch {
          // Ignore invalid package.json
        }
      }
    }
  }
  return null;
}

function getEffectiveVersion(): string {
  return process.env.OMR_APP_VERSION || readPackageJsonVersion() || DEFAULT_OMR_VERSION;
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
  const roots = getWorkspaceSearchRoots();

  const matches: Array<{ filePath: string; fileName: string; mtimeMs: number; size: number }> = [];

  for (const root of roots) {
    for (const relDir of config.candidateRelativeDirs) {
      const fullDir = path.join(root, relDir);
      if (!fs.existsSync(fullDir)) continue;
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(fullDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (config.candidateFilePatterns.some((re) => re.test(entry.name))) {
          const fullPath = path.join(fullDir, entry.name);
          try {
            const stat = fs.statSync(fullPath);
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
  }

  if (matches.length > 0) {
    matches.sort((a, b) => {
      const aPreferred = a.fileName.toLowerCase() === expectedName.toLowerCase() ? 1 : 0;
      const bPreferred = b.fileName.toLowerCase() === expectedName.toLowerCase() ? 1 : 0;
      if (aPreferred !== bPreferred) return bPreferred - aPreferred;
      const aExact = a.fileName.toLowerCase().includes("genalpha") ? 1 : 0;
      const bExact = b.fileName.toLowerCase().includes("genalpha") ? 1 : 0;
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

/**
 * Resolves a mobile installer binary or external store/hosted URL for download.
 */
export function resolveOmrInstallerBinary(
  rawTarget: string
): {
  target: OmrInstallerTarget;
  filePath: string | null;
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
        : null;

  if (!mapped) return null;

  const cfg = TARGET_CONFIGS.find((c) => c.target === mapped);
  if (!cfg) return null;

  const version = getEffectiveVersion();
  const located = locateTargetArtifact(cfg, version);

  return {
    target: cfg.target,
    filePath: located.filePath,
    fileName: located.fileName,
    mimeType: cfg.mimeType,
    externalUrl: located.externalUrl,
    sizeBytes: located.sizeBytes,
  };
}

export function getOmrAppReleaseInfo(baseOrigin?: string): OmrAppReleaseInfo {
  const version = getEffectiveVersion();
  const cleanOrigin = (baseOrigin || "").replace(/\/+$/, "");

  const artifacts: OmrInstallerArtifact[] = TARGET_CONFIGS.map((cfg) => {
    const located = locateTargetArtifact(cfg, version);
    const available = Boolean(located.filePath || located.externalUrl);
    const routePath = `/api/omr/download/${cfg.target}`;
    const resolvedDownloadUrl = located.externalUrl
      ? located.externalUrl
      : cleanOrigin
        ? `${cleanOrigin}${routePath}`
        : routePath;

    return {
      target: cfg.target,
      label: cfg.label,
      platform: cfg.platform,
      archOrExt: cfg.archOrExt,
      description: cfg.description,
      fileName: located.fileName,
      mimeType: cfg.mimeType,
      available,
      sizeBytes: located.sizeBytes,
      sizeLabel: available
        ? located.sizeBytes
          ? formatBytes(located.sizeBytes)
          : "App Store / External"
        : "Not yet published",
      downloadUrl: resolvedDownloadUrl,
      externalUrl: located.externalUrl,
    };
  });

  const urlByTarget = (t: OmrInstallerTarget) =>
    artifacts.find((a) => a.target === t)?.downloadUrl ||
    (cleanOrigin ? `${cleanOrigin}/api/omr/download/${t}` : `/api/omr/download/${t}`);

  return {
    version,
    appName: "GenAlpha OMR Mobile App",
    releaseNotes: DEFAULT_RELEASE_NOTES,
    pubDate: new Date().toISOString(),
    artifacts,
    downloads: {
      android: urlByTarget("android"),
      ios: urlByTarget("ios"),
    },
  };
}
