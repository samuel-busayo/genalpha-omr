import type { Metadata } from "next";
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
      { url: "/icon.png?v=0.1.3b", type: "image/png" },
      { url: "/favicon.ico?v=0.1.3b", sizes: "any" },
    ],
    shortcut: "/favicon.ico?v=0.1.3b",
    apple: "/icon.png?v=0.1.3b",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@400;500;600;700&family=Roboto:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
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
