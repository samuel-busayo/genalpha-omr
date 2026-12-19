import Link from "next/link";
import Image from "next/image";
import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";

export default function PortalNotFound() {
    const appVersion = getOmrAppReleaseInfo().version;
    return (
        <div className="h-screen w-full bg-slate-50 flex flex-col items-center justify-center px-6 text-center">
            <div className="max-w-md w-full space-y-8">
                {/* Logo */}
                <Link href="https://omrtech.app" className="inline-flex items-center gap-3 justify-center">
                    <img src="/icon.png" alt="GenAlpha OMR Logo" className="h-10 w-auto object-contain" />
                    <span className="text-xl font-bold tracking-tight text-primary">GenAlpha OMR</span>
                </Link>

                {/* Error Illustration */}
                <div className="relative mx-auto w-32 h-32 flex items-center justify-center">
                    <div className="absolute inset-0 bg-rose-100 rounded-full animate-pulse" />
                    <span className="relative text-6xl select-none">🏫</span>
                </div>

                {/* Message */}
                <div className="space-y-3">
                    <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                        Portal Not Found
                    </h1>
                    <p className="text-slate-500 text-base leading-relaxed">
                        This school portal doesn&apos;t exist or may have been removed.
                        Please double-check the URL or contact your school administrator.
                    </p>
                </div>

                {/* Divider */}
                <div className="border-t border-slate-200" />

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Link
                        href="https://omrtech.app/register"
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-primary text-white text-sm font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all hover:-translate-y-0.5"
                    >
                        Register Your School
                    </Link>
                    <Link
                        href="https://omrtech.app"
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-white text-slate-700 text-sm font-semibold border border-slate-200 hover:bg-slate-50 transition-all hover:-translate-y-0.5"
                    >
                        Go to Homepage
                    </Link>
                </div>

                <p className="text-xs text-slate-400 font-medium">
                    GenAlpha OMR Engine v{appVersion} &bull; A product of{" "}
                    <strong className="text-slate-500">GenAlpha EdTech Solution</strong>
                </p>
            </div>
        </div>
    );
}
