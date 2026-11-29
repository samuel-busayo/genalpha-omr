const path = require("node:path");

const monorepoRoot = path.resolve(__dirname, "../../");
const rootNodeModules = path.resolve(monorepoRoot, "node_modules");

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: monorepoRoot,
  turbopack: {
    root: monorepoRoot,
    resolveAlias: {
      "clsx": "../../node_modules/clsx/dist/clsx.js",
      "tailwind-merge": "../../node_modules/tailwind-merge/dist/bundle-cjs.js",
      "tslib": "../../node_modules/tslib/tslib.es6.js",
      "@supabase/supabase-js": "../../node_modules/@supabase/supabase-js/dist/index.cjs",
      "fflate": "../../node_modules/fflate/esm/browser.js",
      "jspdf": "../../node_modules/jspdf/dist/jspdf.es.min.js",
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "clsx": path.resolve(rootNodeModules, "clsx/dist/clsx.js"),
      "tailwind-merge": path.resolve(rootNodeModules, "tailwind-merge/dist/bundle-cjs.js"),
      "tslib": path.resolve(rootNodeModules, "tslib/tslib.es6.js"),
      "@supabase/supabase-js": path.resolve(rootNodeModules, "@supabase/supabase-js/dist/index.cjs"),
    };
    config.watchOptions = {
      ...(config.watchOptions || {}),
      ignored: [
        "**/node_modules/**",
        "**/.git/**",
        "C:/DumpStack.log.tmp",
        "C:/hiberfil.sys",
        "C:/pagefile.sys",
        "C:/swapfile.sys",
      ],
    };
    return config;
  },
  serverExternalPackages: ["@prisma/client", "mammoth", "@react-pdf/renderer", "xlsx", "jszip", "docx"],
  outputFileTracingIncludes: {
    "/api/**/*": ["../../packages/db/prisma/client/**/*"],
    "/**/*": ["../../packages/db/prisma/client/**/*"],
  },
  outputFileTracingExcludes: {
    "*": [
      "public/downloads/*.apk",
      "public/downloads/*.ipa",
      "public/downloads/*.exe",
      "public/downloads/*.msi",
      "../../apps/omr-app/**",
      "../../.tmp*/**",
    ],
  },
  async headers() {
    return [
      {
        source: "/downloads/:path*.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/downloads/:path*.exe",
        headers: [
          { key: "Content-Type", value: "application/vnd.microsoft.portable-executable" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/downloads/:path*.msi",
        headers: [
          { key: "Content-Type", value: "application/x-msi" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "55mb",
    },
  },
  images: {
    dangerouslyAllowSVG: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "placehold.co",
      },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

module.exports = nextConfig;
