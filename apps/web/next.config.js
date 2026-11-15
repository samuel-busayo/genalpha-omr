import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootNodeModules = path.resolve(__dirname, "../../node_modules");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  turbopack: {
    root: path.resolve(__dirname, "../../"),
    resolveAlias: {
      "clsx": "../../node_modules/clsx/dist/clsx.js",
      "tailwind-merge": "../../node_modules/tailwind-merge/dist/bundle-cjs.js",
      "tslib": "../../node_modules/tslib/tslib.es6.js",
      "@supabase/supabase-js": "../../node_modules/@supabase/supabase-js/dist/index.cjs",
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
  transpilePackages: ["jspdf", "fflate"],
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

export default nextConfig;
