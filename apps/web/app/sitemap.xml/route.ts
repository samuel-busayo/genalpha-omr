import { NextResponse } from "next/server";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}`
  : "https://genalphaedtech.com";

const DEMO_DOMAIN = `https://demo.${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}`;

// Helper to format dates consistently
const now = new Date().toISOString();

/**
 * Sitemap Index — references two child sitemaps:
 *   1. Root domain (marketing + registration)
 *   2. Demo subdomain (live interactive demo portal)
 *
 * This structure helps Google Search Console, Bing, and AI-based
 * GEO crawlers (Perplexity, ChatGPT, etc.) understand the full
 * surface area of GenAlpha OMR and what each section does.
 */
export async function GET() {
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">

  <!--
    ══════════════════════════════════════════════════════════
    GenAlpha OMR – Sitemap Index
    Generated: ${now}

    GenAlpha OMR is a SaaS school management platform that
    instantly provisions private, dedicated portals for schools.
    Each school gets its own subdomain (e.g. myschool.genalphaedtech.com)
    with role-based access for Directors, Admins, and Examiners.

    This index points to two separate sitemaps:
      1. /sitemap-main.xml   — Root marketing + registration pages
      2. /sitemap-demo.xml   — The interactive live demo portal
    ══════════════════════════════════════════════════════════
  -->

  <!-- Root domain: marketing pages and school registration -->
  <sitemap>
    <loc>${ROOT_DOMAIN}/sitemap-main.xml</loc>
    <lastmod>${now}</lastmod>
  </sitemap>

  <!-- Demo subdomain: live interactive demo portal for prospective schools -->
  <sitemap>
    <loc>${DEMO_DOMAIN}/sitemap-demo.xml</loc>
    <lastmod>${now}</lastmod>
  </sitemap>

</sitemapindex>`;

  return new NextResponse(sitemap, {
    headers: { "Content-Type": "application/xml" },
  });
}
