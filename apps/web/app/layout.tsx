import type { Metadata } from "next";
import { headers } from "next/headers";
import { CURRENT_OMR_APP_VERSION } from "@/lib/app-version";
import { getTenantInfo, resolveTenant } from "@/lib/tenant";
import { hexToHsl } from "@/lib/utils";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { TopProgressBar } from "@/components/navigation-progress";

const interVariable = "--font-inter";
const robotoVariable = "--font-roboto";
const outfitVariable = "--font-outfit";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_ROOT_DOMAIN
      ? `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}`
      : "https://omrtech.app"
  ),
  title: {
    default: "GenAlpha OMR | High-Precision Optical Mark Recognition Platform",
    template: "%s | GenAlpha OMR",
  },
  description:
    "Provision your dedicated single-campus or multi-campus OMR assessment portal in minutes. Design bubble sheets, package offline exam bundles, and grade with deterministic vision accuracy.",
  keywords: [
    "GenAlpha OMR",
    "Optical Mark Recognition",
    "OMR Bubble Sheet",
    "Offline OMR Scanner",
    "Multi-Campus Assessment Portal",
    "GenAlpha EdTech Solution",
  ],
  authors: [{ name: "GenAlpha EdTech Solution LTD", url: "https://omrtech.app" }],
  creator: "GenAlpha EdTech Solution LTD",
  publisher: "GenAlpha EdTech Solution LTD",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    title: "GenAlpha OMR | Institutional Optical Mark Recognition System",
    description:
      "Launch your dedicated school OMR portal in minutes. Generate printable OMR sheets and grade exams offline on Desktop & Android.",
    siteName: "GenAlpha OMR",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "GenAlpha OMR Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "GenAlpha OMR | Institutional Optical Mark Recognition System",
    description: "Design OMR bubble sheets and grade exams offline. Built by GenAlpha EdTech Solution LTD.",
    images: ["/icon.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: `/icon.png?v=${CURRENT_OMR_APP_VERSION}`, type: "image/png" },
      { url: `/favicon.ico?v=${CURRENT_OMR_APP_VERSION}`, sizes: "any" },
    ],
    shortcut: `/favicon.ico?v=${CURRENT_OMR_APP_VERSION}`,
    apple: `/icon.png?v=${CURRENT_OMR_APP_VERSION}`,
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let tenantCss = "";
  try {
    const headerList = await headers();
    const subdomain = (headerList.get("x-subdomain") || "").trim().toLowerCase();
    if (subdomain) {
      const tenant = await resolveTenant(subdomain);
      const info = getTenantInfo(tenant);
      if (info && (info.themePrimary || info.themeSecondary)) {
        let vars = "";
        if (info.themePrimary) {
          const primaryHsl = hexToHsl(info.themePrimary);
          vars += `--primary: ${primaryHsl}; --ring: ${primaryHsl};`;
        }
        if (info.themeSecondary) {
          const secondaryHsl = hexToHsl(info.themeSecondary);
          vars += `--secondary: ${secondaryHsl}; --accent: ${secondaryHsl};`;
        }
        tenantCss = `:root, .dark { ${vars} }`;
      }
    }
  } catch {
    // Non-request static render fallback keeps default palette cleanly
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;500;600;700&family=Roboto:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
        {tenantCss && (
          <style
            id="omr-tenant-theme"
            dangerouslySetInnerHTML={{ __html: tenantCss }}
          />
        )}
      </head>
      <body
        className={cn(
          "min-h-screen bg-background font-sans antialiased",
          interVariable,
          robotoVariable,
          outfitVariable
        )}
      >
        <Suspense fallback={null}>
          <TopProgressBar />
        </Suspense>
        {children}
        <Toaster position="top-center" richColors />
        <SpeedInsights />
      </body>
    </html>
  );
}
