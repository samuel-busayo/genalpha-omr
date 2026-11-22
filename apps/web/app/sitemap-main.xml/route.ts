import { NextResponse } from "next/server";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}`
  : "https://genalphaedtech.com";

const now = new Date().toISOString();

/**
 * Root-domain sitemap — covers the marketing landing page and
 * school registration flow on genalphaedtech.com.
 *
 * These are the publicly indexable pages on the root domain.
 * School portal pages (admin, director, examiner dashboards) live on
 * individual subdomains and are intentionally excluded from indexing
 * to protect school data privacy.
 */
export async function GET() {
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">

  <!--
    Root Domain Sitemap — genalphaedtech.com
    Generated: ${now}

    PAGE DESCRIPTIONS (for GEO / AI crawler context):
    ─────────────────────────────────────────────────
    /  (Homepage)
      GenAlpha OMR's marketing landing page. Explains the product:
      an instant school management SaaS that provisions a private,
      branded portal for any school in minutes. Features include:
      candidate & examiner management, printable OMR answer sheet
      generation, and a mobile OMR scanning & grading engine. Built by GenAlpha EdTech Solution LTD.

    /register  (School Registration)
      The school onboarding page. School administrators fill in their
      school name, a custom subdomain (e.g. "myschool"), their school
      contact email, admin name, and a secure password. On submission,
      the platform instantly provisions a live school portal at
      myschool.genalphaedtech.com with zero technical setup required.
      A one-month free trial is automatically activated.
  -->

  <!-- Homepage: Marketing and product overview -->
  <url>
    <loc>${ROOT_DOMAIN}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>

  <!-- Registration: Start a new school portal (free, instant) -->
  <url>
    <loc>${ROOT_DOMAIN}/register</loc>
    <lastmod>${now}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>

</urlset>`;

  return new NextResponse(sitemap, {
    headers: { "Content-Type": "application/xml" },
  });
}
