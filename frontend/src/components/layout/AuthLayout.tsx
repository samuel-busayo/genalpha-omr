import React from "react";
import { Link } from "react-router-dom";
import { hexToHsl } from "@/lib/utils";

interface AuthLayoutProps {
  children: React.ReactNode;
  logoUrl?: string | null;
  schoolName?: string | null;
  themePrimary?: string | null;
  themeSecondary?: string | null;
}

export function AuthLayout({
  children,
  logoUrl,
  schoolName,
  themePrimary,
  themeSecondary,
}: AuthLayoutProps) {
  const currentYear = new Date().getFullYear();

  const getThemeStyles = () => {
    if (!themePrimary) return null;
    try {
      const primaryHsl = hexToHsl(themePrimary);
      let styles = `--primary: ${primaryHsl};\n--ring: ${primaryHsl};\n`;
      if (themeSecondary) {
        const secondaryHsl = hexToHsl(themeSecondary);
        styles += `--secondary: ${secondaryHsl};\n--accent: ${secondaryHsl};\n`;
      }
      return (
        <style dangerouslySetInnerHTML={{ __html: `
          :root {
            ${styles}
          }
        `}} />
      );
    } catch (e) {
      console.error("Failed to parse theme colors", e);
      return null;
    }
  };

  return (
    <div className="h-screen w-full bg-white overflow-hidden flex">
      {getThemeStyles()}
      
      {/* Left side: Form content */}
      <div className="flex w-full flex-col px-4 sm:px-8 lg:flex-none lg:w-[500px] xl:w-[600px] lg:px-8 xl:px-12 bg-white z-20 relative shadow-2xl lg:shadow-[20px_0_60px_-15px_rgba(0,0,0,0.05)] overflow-y-auto">
        <div className="mx-auto w-full max-w-md sm:max-w-xl animate-in fade-in slide-in-from-left-8 duration-700 delay-150 fill-mode-both flex flex-col items-center text-center py-6 sm:py-8 min-h-full">
          {/* Logo */}
          <div className="flex flex-col items-center group mt-0 transition-all duration-500 hover:scale-105">
            <Link to="/" className="inline-flex items-center justify-center">
              {logoUrl ? (
                <img 
                  src={logoUrl} 
                  alt={`${schoolName || 'School'} Logo`} 
                  className="h-12 sm:h-16 w-auto object-contain drop-shadow-sm" 
                />
              ) : schoolName ? (
                <div className="flex items-center gap-3 py-2">
                  <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-primary text-white flex items-center justify-center font-black text-xl sm:text-2xl shadow-sm">
                    {schoolName.substring(0, 1).toUpperCase()}
                  </div>
                  <span className="text-lg sm:text-xl font-bold tracking-tight text-primary">{schoolName}</span>
                </div>
              ) : (
                <img 
                  src="/images/GenAlpha_OMR_Logo.png" 
                  alt="GenAlpha OMR Logo" 
                  className="h-10 sm:h-12 w-auto object-contain scale-[2.0] origin-center" 
                />
              )}
            </Link>
          </div>

          {/* Page Content */}
          <div className="w-full mt-1 flex-1">
            {children}
          </div>

          {/* Footer inside layout */}
          <div className="mt-auto pt-6 sm:pt-8 border-t border-slate-100 w-full flex flex-col items-center justify-center gap-1.5">
            <p className="text-[9px] sm:text-[10px] font-bold text-slate-400 capitalize tracking-[0.2em] flex items-center justify-center gap-2">
              <span className="h-px w-6 sm:w-8 bg-slate-200" />
              GenAlpha OMR V1.0
              <span className="h-px w-6 sm:w-8 bg-slate-200" />
            </p>
            <p className="text-[8px] sm:text-[9px] font-bold text-slate-400 uppercase tracking-[0.1em] text-center">
              GenAlpha Edtech Solution Ecosystem © {currentYear}
            </p>
          </div>
        </div>
      </div>

      {/* Right side: Image */}
      <div className="relative hidden w-0 flex-1 lg:block bg-slate-900">
        <img
          className="absolute inset-0 h-full w-full object-cover"
          src="/images/side_image.png"
          alt="OMR workspace"
        />
        <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />

        <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
          <h2 className="text-5xl font-extrabold leading-tight">GenAlpha OMR<br />Engine</h2>
          <p className="text-xl text-slate-200 max-w-lg leading-relaxed">
            Streamlining grading workflows with custom bubble sheet generation, instant mobile scanning, and real-time portal results synchronization.
          </p>
        </div>
      </div>
    </div>
  );
}
