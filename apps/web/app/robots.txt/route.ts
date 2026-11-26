import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const hostname = req.headers.get("host") || "";
  
  // Base domains we know about. (Includes localhost for dev)
  const BASE_DOMAINS = [
    process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    "omrtech.app",
    "genalphaedtech.com",
    "genalphaomr.vercel.app",
    "localhost:3000",
    "localhost",
  ].filter(Boolean) as string[];

  const isRootHostname = BASE_DOMAINS.some(d => hostname === d || hostname === `www.${d}`);

  if (isRootHostname) {
    // Root domain: Allow crawling, block protected paths.
    const baseUrl = process.env.NEXT_PUBLIC_ROOT_DOMAIN 
      ? `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}` 
      : "https://omrtech.app";

    const body = `User-agent: *
Allow: /
Allow: /register
Disallow: /admin/
Disallow: /director/
Disallow: /examiner/
Disallow: /control-room/

Sitemap: ${baseUrl}/sitemap.xml
Sitemap: ${baseUrl}/sitemap-main.xml
Sitemap: https://demo.${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app"}/sitemap-demo.xml
`;
    return new NextResponse(body, {
      headers: { "Content-Type": "text/plain" }
    });
  } else {
    // Subdomain: Block EVERYTHING to prevent duplicate index issues.
    const body = `User-agent: *
Disallow: /
`;
    return new NextResponse(body, {
      headers: { "Content-Type": "text/plain" }
    });
  }
}
