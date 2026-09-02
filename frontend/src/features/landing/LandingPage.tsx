import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";

import { HeroSection } from "./components/HeroSection";
import { FeaturesSection } from "./components/FeaturesSection";
import { Footer } from "./components/Footer";
import { getTenantSlug } from "@/lib/utils";

export function LandingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const slug = getTenantSlug();

  useEffect(() => {
    if (slug) {
      navigate("/login", { replace: true });
    }
  }, [slug, navigate]);

  if (slug) {
    return null;
  }

  const NAV_LINKS = [
    { label: "Home", href: "/" },
    { label: "Register", href: "/register" },
    { label: "Download Resources", href: "#resources" },
  ];

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-[#002147] font-body selection:bg-[#FFD700] selection:text-[#002147] relative">
      {/* Navbar (Mirror of parent) */}
      <nav className="sticky top-0 w-[95%] md:w-[85%] lg:w-[75%] max-w-[1440px] z-50 flex justify-between items-center px-4 sm:px-6 py-1.5 mx-auto bg-white/90 backdrop-blur-[20px] border border-gray-100 shadow-lg rounded-full transition-all duration-300 mt-4">
        {/* Logo */}
        <Link to="/" className="flex items-center shrink-0 -ml-2">
          <img 
            src="/images/GenAlpha_OMR_Logo.png" 
            alt="GenAlpha OMR Logo" 
            className="h-10 md:h-12 w-auto object-contain scale-[1.75] origin-left mix-blend-multiply"
          />
        </Link>

        {/* Desktop Nav */}
        <div className="hidden md:flex gap-6">
          {NAV_LINKS.map((link) => {
            const isActive = location.pathname === link.href || (link.href.startsWith("#") && false);
            return (
              <Link
                key={link.href}
                to={link.href}
                className={
                  "font-display text-[11px] tracking-[0.2em] uppercase font-bold transition-all duration-300 ease-in-out px-2 pb-0.5 " +
                  (isActive
                    ? "text-[#002147] border-b-2 border-[#FFD700]"
                    : "text-slate-500 hover:text-[#002147]")
                }
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* CTA + Hamburger */}
        <div className="flex items-center gap-4">
          <a href="https://genalphaedtech.com" target="_blank" rel="noopener noreferrer" className="hidden lg:block">
            <button className="px-5 py-2 bg-[#FFD700] text-[#002147] font-display text-[11px] font-black rounded-full hover:scale-105 active:scale-95 duration-200 transition-all shadow-sm hover:shadow-md">
              Visit GenAlpha Edtech
            </button>
          </a>
          <button
            className="md:hidden text-[#002147] p-2 rounded-xl hover:bg-gray-100 transition-colors"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="absolute top-[calc(100%+12px)] left-0 w-full md:hidden bg-white border border-gray-100 shadow-2xl rounded-2xl overflow-hidden z-50">
            <ul className="flex flex-col px-4 py-6 gap-2">
              {NAV_LINKS.map((link) => {
                const isActive = location.pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      to={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={
                        "flex px-6 py-4 rounded-xl text-sm font-display font-black uppercase tracking-widest transition-all " +
                        (isActive
                          ? "bg-[#FFD700] text-[#002147]"
                          : "text-[#002147]/70 hover:text-[#002147] hover:bg-gray-50")
                      }
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className="overflow-x-hidden">
        <HeroSection />
        <FeaturesSection />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
