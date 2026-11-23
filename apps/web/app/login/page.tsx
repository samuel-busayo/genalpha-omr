import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { resolveTenant } from "@/lib/tenant";
import { LoginClientForm } from "./client-form";
import { hexToHsl } from "@/lib/utils";
import { ScanLine } from "lucide-react";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "Login to your OMR Portal — GenAlpha OMR",
    description: "Sign in to your school's GenAlpha OMR workspace to generate bubble sheets, manage examiners, and grade exams.",
    alternates: {
        canonical: "/login",
    },
};

export default async function LoginPage() {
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
            schoolName = sch.campusName ? `${grp?.name || sch.name} — ${sch.campusName}` : sch.name;
            title = `Welcome to ${schoolName}`;
            subtitle = "Print custom exam sheets, scan with mobile, and instantly sync graded results.";
            schoolLogoUrl = sch.logoUrl || grp?.logoUrl || null;
            themePrimary = sch.themePrimary || grp?.themePrimary || null;
            themeSecondary = sch.themeSecondary || grp?.themeSecondary || null;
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
        <div className="h-screen w-full bg-white overflow-hidden flex">
            {getThemeStyles()}

            {/* Left side: Form */}
            <div className="flex w-full flex-col justify-center px-6 sm:px-12 lg:flex-none lg:w-[450px] xl:w-[500px] lg:px-12 xl:px-20 bg-white z-20 relative shadow-2xl lg:shadow-[20px_0_60px_-15px_rgba(0,0,0,0.05)]">
                <div className="mx-auto w-full max-w-sm sm:max-w-md animate-in fade-in slide-in-from-left-8 duration-700 delay-150 fill-mode-both flex flex-col items-center text-center">
                    <div className="flex flex-col items-center group mt-6 sm:mt-8 transition-all duration-500 hover:scale-105">
                        <Link href="/" className="inline-flex items-center gap-3">
                            {schoolLogoUrl ? (
                                <img src={schoolLogoUrl} alt={`${schoolName} Logo`} className="h-12 sm:h-16 w-auto object-contain drop-shadow-sm transition-transform duration-300" />
                            ) : schoolName ? (
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-primary text-white flex items-center justify-center font-black text-xl sm:text-2xl shadow-sm">
                                        {schoolName.substring(0, 1).toUpperCase()}
                                    </div>
                                    <span className="text-lg sm:text-xl font-bold tracking-tight text-primary">{schoolName}</span>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2.5">
                                    <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center text-white shadow-sm">
                                        <ScanLine className="h-5 w-5" />
                                    </div>
                                    <span className="text-lg sm:text-xl font-bold tracking-tight text-primary">GenAlpha OMR</span>
                                </div>
                            )}
                        </Link>
                    </div>

                    <div className="mt-6">
                        <h2 className="text-[19px] sm:text-[22px] font-bold text-primary tracking-tight leading-tight capitalize">
                            {title}
                        </h2>
                        <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                            {subtitle}
                        </p>
                    </div>

                    <div className="py-2 w-full text-left">
                        <LoginClientForm
                            subdomain={subdomain || ""}
                            isMultiCampus={isMultiCampusGroup}
                            campuses={campuses}
                            fixedCampusId={fixedCampusId || undefined}
                            activeCampusLabel={activeCampusLabel || undefined}
                        />
                    </div>

                    <div className="mt-4 mb-4 sm:mb-6 pt-3 sm:pt-4 border-t border-slate-100 w-full">
                        <p className="text-[9px] sm:text-[10px] font-bold text-slate-400 capitalize tracking-[0.2em] flex items-center justify-center gap-2">
                            <span className="h-px w-6 sm:w-8 bg-slate-200" />
                            {schoolName ? `Powered by GenAlpha OMR Engine v${process.env.OMR_APP_VERSION || "0.0.4"}` : `GenAlpha OMR Engine v${process.env.OMR_APP_VERSION || "0.0.4"}`}
                        </p>
                    </div>
                </div>
            </div>

            {/* Right side: Image */}
            <div className="relative hidden w-0 flex-1 lg:block bg-slate-900">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/portalLogin_image.png"
                    alt="Exam grading environment"
                />
                <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />

                <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
                    <h2 className="text-5xl font-extrabold leading-tight">Zero-Friction <br />OMR Assessment</h2>
                    <p className="text-xl text-slate-200 max-w-lg leading-relaxed">
                        Generate high-precision vector bubble sheets, grade offline with the Examiner App, and publish verified results in minutes.
                    </p>
                </div>
            </div>
        </div>
    );
}
