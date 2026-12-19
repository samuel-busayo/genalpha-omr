import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { resolveEffectiveSchoolBranding, resolveTenant } from "@/lib/tenant";
import { LoginClientForm } from "./client-form";
import { hexToHsl } from "@/lib/utils";
import { ScanLine } from "lucide-react";
import { Metadata } from "next";
import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";

export const metadata: Metadata = {
    title: "Login to your OMR Portal — GenAlpha OMR",
    description: "Sign in to your school's GenAlpha OMR workspace to generate bubble sheets, manage examiners, and grade exams.",
    alternates: {
        canonical: "/login",
    },
};

export default async function LoginPage() {
    const appVersion = getOmrAppReleaseInfo().version;
    const headersList = await headers();
    const subdomain = headersList.get("x-subdomain");

    let schoolName: string | null = null;
    let title = "Sign in to your workspace";
    let subtitle = "Print custom OMR exam sheets, scan via Examiner App, and sync graded results.";
    let schoolLogoUrl: string | null = null;
    let themePrimary: string | null = null;
    let themeSecondary: string | null = null;
    let campuses: Array<{ id: string; name: string; campusName: string | null }> = [];
    let fixedCampusId: string | null = null;
    let isMultiCampusGroup = false;
    let activeCampusLabel: string | null = null;

    if (subdomain) {
        const tenant = await resolveTenant(subdomain);

        if (!tenant) {
            redirect("/portal-not-found");
        }

        if (tenant.type === "GROUP") {
            isMultiCampusGroup = true;
            schoolName = tenant.group.name;
            title = `Welcome to ${schoolName}`;
            subtitle = "Multi-Campus OMR Gateway — choose Director or your Campus to sign in.";
            schoolLogoUrl = tenant.group.logoUrl;
            themePrimary = tenant.group.themePrimary;
            themeSecondary = tenant.group.themeSecondary;
            campuses = tenant.campuses.map((c) => ({
                id: c.id,
                name: c.name,
                campusName: c.campusName,
            }));
        } else if (tenant.type === "CAMPUS_DIRECT") {
            const sch = tenant.school;
            const grp = tenant.group;
            const effectiveBranding = resolveEffectiveSchoolBranding(sch, grp);
            schoolName = sch.campusName ? `${grp?.name || sch.name} — ${sch.campusName}` : sch.name;
            title = `Welcome to ${schoolName}`;
            subtitle = "Print custom exam sheets, scan with mobile, and instantly sync graded results.";
            schoolLogoUrl = effectiveBranding.logoUrl;
            themePrimary = effectiveBranding.themePrimary;
            themeSecondary = effectiveBranding.themeSecondary;
            fixedCampusId = sch.id;
            activeCampusLabel = sch.campusName?.trim() || sch.name;
        } else {
            const sch = tenant.school;
            schoolName = sch.name;
            title = `Welcome to ${schoolName}`;
            subtitle = "Print custom exam sheets, scan with mobile, and instantly sync graded results.";
            schoolLogoUrl = sch.logoUrl;
            themePrimary = sch.themePrimary;
            themeSecondary = sch.themeSecondary;
        }
    }

    const getThemeStyles = () => {
        if (!themePrimary && !themeSecondary) return null;

        let styles = "";
        if (themePrimary) styles += `--primary: ${hexToHsl(themePrimary)};\n--ring: ${hexToHsl(themePrimary)};\n`;
        if (themeSecondary) styles += `--secondary: ${hexToHsl(themeSecondary)};\n--accent: ${hexToHsl(themeSecondary)};\n`;

        return (
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                :root {
                    ${styles}
                }
                .dark {
                    ${styles}
                }
            `,
                }}
            />
        );
    };

    return (
        <div className="min-h-screen min-h-[100dvh] w-full bg-white overflow-x-clip flex flex-col lg:flex-row">
            {getThemeStyles()}

            {/* Left side: Form */}
            <div className="flex w-full min-w-0 flex-1 lg:flex-none lg:w-[440px] xl:w-[480px] 2xl:w-[520px] flex-col px-5 py-6 sm:px-10 sm:py-8 lg:px-10 xl:px-14 2xl:px-16 bg-white z-20 relative shadow-2xl lg:shadow-[20px_0_60px_-15px_rgba(0,0,0,0.05)]">
                <div className="mx-auto my-auto w-full min-w-0 max-w-sm sm:max-w-[400px] animate-in fade-in duration-150 flex flex-col items-center text-center">
                    <div className="flex flex-col items-center group max-w-full transition-all duration-500 hover:scale-105">
                        <Link href="/" className="inline-flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 max-w-full">
                            {schoolLogoUrl ? (
                                <img src={schoolLogoUrl} alt={`${schoolName} Logo`} className="h-11 sm:h-14 w-auto max-w-[220px] object-contain drop-shadow-sm transition-transform duration-300" />
                            ) : schoolName ? (
                                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 max-w-full">
                                    <div className="h-9 w-9 sm:h-11 sm:w-11 shrink-0 rounded-xl bg-primary text-white flex items-center justify-center font-black text-lg sm:text-xl shadow-sm">
                                        {schoolName.substring(0, 1).toUpperCase()}
                                    </div>
                                    <span className="text-base sm:text-xl font-bold tracking-tight text-primary break-words">{schoolName}</span>
                                </div>
                            ) : (
                                <img
                                    src="/brand-logo.png"
                                    alt="GenAlpha OMR"
                                    className="h-14 sm:h-16 w-auto max-w-[240px] object-contain drop-shadow-sm"
                                />
                            )}
                        </Link>
                    </div>

                    <div className="mt-3 sm:mt-4 w-full min-w-0">
                        <h2 className="text-[18px] sm:text-[21px] font-bold text-primary tracking-tight leading-tight capitalize break-words">
                            {title}
                        </h2>
                        <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                            {subtitle}
                        </p>
                    </div>

                    <div className="py-1 w-full text-left">
                        <LoginClientForm
                            subdomain={subdomain || ""}
                            isMultiCampus={isMultiCampusGroup}
                            campuses={campuses}
                            fixedCampusId={fixedCampusId || undefined}
                            activeCampusLabel={activeCampusLabel || undefined}
                        />
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 w-full">
                        <p className="text-[9px] sm:text-[10px] font-bold text-slate-400 capitalize tracking-[0.14em] sm:tracking-[0.2em] flex items-center justify-center gap-2 text-center">
                            <span className="h-px w-4 sm:w-8 shrink-0 bg-slate-200" />
                            <span>
                                {schoolName
                                    ? `Powered by GenAlpha OMR Engine v${appVersion}`
                                    : `GenAlpha OMR Engine v${appVersion}`}
                            </span>
                            <span className="h-px w-4 sm:w-8 shrink-0 bg-slate-200" />
                        </p>
                    </div>
                </div>
            </div>

            {/* Right side: Image */}
            <div className="relative hidden lg:flex lg:flex-1 lg:min-w-0 lg:sticky lg:top-0 lg:h-[100dvh] bg-slate-900 overflow-hidden items-end">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/brand-hero.png"
                    alt="GenAlpha OMR assessment workspace"
                />
                <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />

                <div className="relative w-full p-8 lg:p-10 xl:p-14 2xl:p-16 text-white z-10 space-y-3 xl:space-y-4 max-w-2xl">
                    <h2 className="text-3xl xl:text-4xl 2xl:text-5xl font-extrabold leading-tight tracking-tight break-words">
                        Zero-Friction <br />OMR Assessment
                    </h2>
                    <p className="text-base xl:text-lg 2xl:text-xl text-slate-200 max-w-lg leading-relaxed">
                        Generate high-precision vector bubble sheets, grade offline with the Examiner App, and publish verified results in minutes.
                    </p>
                </div>
            </div>
        </div>
    );
}
