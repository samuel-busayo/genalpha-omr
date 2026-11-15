import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

export default function SuperAdminLoginPage() {
    return (
        <div className="flex min-h-screen bg-slate-950">
            {/* Left side: Form */}
            <div className="flex w-full flex-col justify-center px-4 sm:px-6 lg:flex-none lg:w-1/2 lg:px-20 xl:px-24 bg-slate-900 border-r border-slate-800">
                <div className="mx-auto w-full max-w-sm lg:w-[400px]">
                    <div className="flex flex-col">
                        <Link href="/" className="flex items-center gap-2 font-bold text-2xl tracking-tight text-white mb-2">
                            <Image src="/schmgt_logo.png" alt="SchMgtPortal Logo" width={40} height={40} className="object-contain" style={{ height: '40px', width: 'auto' }} />
                            <span>SchMgtPortal</span>
                        </Link>
                        <h2 className="mt-8 text-3xl font-bold tracking-tight text-slate-900">SchMgtPortal Staff</h2>
                        <p className="mt-2 text-sm text-slate-400">Restricted SchMgtPortal Staff Portal</p>
                    </div>

                    <form className="mt-8 space-y-6">
                        <div className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="email" className="text-slate-300">Staff Email</Label>
                                <Input id="email" type="email" required placeholder="staff@schmgtportal.com" className="h-11 bg-slate-50 border-slate-700 text-white placeholder:text-slate-600" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="password" className="text-slate-300">Password</Label>
                                <PasswordInput id="password" type="password" required className="h-12 bg-slate-950 border-slate-700 text-white" />
                            </div>
                            <div className="space-y-2 pt-2">
                                <Label htmlFor="2fa" className="text-slate-300">2FA Security Code</Label>
                                <Input id="2fa" type="text" maxLength={6} required placeholder="000000" className="h-12 bg-slate-950 border-slate-700 text-white tracking-[0.5em] text-center text-lg font-mono" />
                            </div>
                        </div>
                        <Button type="button" className="w-full h-12 text-base font-bold bg-primary hover:bg-primary/90 text-white mt-6 transition-colors" asChild>
                            <Link href="/super">Authenticate</Link>
                        </Button>
                    </form>

                    <div className="mt-10 pt-6 border-t border-slate-800 flex justify-center">
                        <Link href="/" className="text-sm font-medium text-slate-500 hover:text-white transition-colors">
                            &larr; Return to Public Site
                        </Link>
                    </div>
                </div>
            </div>

            {/* Right side: Image */}
            <div className="relative hidden w-0 flex-1 lg:block bg-slate-950 border-l border-slate-800 shadow-2xl">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=2000&auto=format&fit=crop"
                    alt="Server room infrastructure"
                />
                <div className="absolute inset-0 bg-slate-900/80 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/60 to-transparent" />

                <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
                    <h2 className="text-5xl font-extrabold leading-tight">Global <br />Infrastructure</h2>
                    <p className="text-xl text-slate-300 max-w-lg leading-relaxed">
                        Monitor, scale, and secure thousands of educational tenants from a single unified control plane.
                    </p>
                </div>
            </div>
        </div>
    );
}
