import { Metadata } from "next";
import MarketingPageClient from "./page-client";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function MarketingPage() {
  return <MarketingPageClient />;
}
