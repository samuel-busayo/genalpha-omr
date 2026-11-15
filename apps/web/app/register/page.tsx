import { Metadata } from "next";
import RegisterPageClient from "./page-client";

export const metadata: Metadata = {
  title: "Register Your School",
  description: "Instantly provision your bespoke GenAlpha OMR platform. Create your free school portal in minutes.",
  alternates: {
    canonical: "/register",
  },
};

export default function RegisterPage() {
  return <RegisterPageClient />;
}
