"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateSchoolName, uploadSchoolLogo } from "@/app/actions/admin";
import { CheckCircle2, Loader2, AlertCircle, UploadCloud, Trash2, Building2 } from "lucide-react";

import { Palette, Pipette } from "lucide-react";

const PRIMARY_COLORS = [
    { name: "Navy Blue", value: "#141f52" },
    { name: "Slate", value: "#0f172a" },
    { name: "Ocean", value: "#0369a1" },
    { name: "Indigo", value: "#3730a3" },
    { name: "Violet", value: "#5b21b6" },
    { name: "Crimson", value: "#881337" },
    { name: "Emerald", value: "#064e3b" },
    { name: "Forest", value: "#14532d" },
    { name: "Teal", value: "#0f766e" },
    { name: "Cyan", value: "#0e7490" },
    { name: "Blue", value: "#1d4ed8" },
    { name: "Fuchsia", value: "#86198f" },
    { name: "Rose", value: "#9f1239" },
    { name: "Ruby", value: "#7f1d1d" },
    { name: "Brown", value: "#78350f" },
    { name: "Bronze", value: "#713f12" },
    { name: "Olive", value: "#3f6212" },
    { name: "Pine", value: "#1e3a8a" },
    { name: "Charcoal", value: "#1f2937" },
    { name: "Midnight", value: "#020617" }
];

const SECONDARY_COLORS = [
    { name: "Orange", value: "#FF6D1F" },
    { name: "Amber", value: "#f59e0b" },
    { name: "Yellow", value: "#eab308" },
    { name: "Emerald", value: "#10b981" },
    { name: "Blue", value: "#3b82f6" },
    { name: "Violet", value: "#8b5cf6" },
    { name: "Pink", value: "#ec4899" },
    { name: "Rose", value: "#f43f5e" },
    { name: "Crimson", value: "#dc2626" },
    { name: "Rust", value: "#b45309" },
    { name: "Deep Red", value: "#991b1b" },
    { name: "Dark Purple", value: "#4c1d95" },
    { name: "Mahogany", value: "#701a75" },
    { name: "Forest", value: "#065f46" },
    { name: "Midnight Blue", value: "#1e3a8a" },
    { name: "Dark Bronze", value: "#854d0e" },
    { name: "Plum", value: "#7e22ce" },
    { name: "Slate", value: "#0f172a" },
    { name: "Navy Blue", value: "#141f52" },
    { name: "Dark", value: "#09090b" }
];

export function SettingsForm({ school }: { school: { name: string; subdomain: string; logoUrl?: string | null; themePrimary?: string | null; themeSecondary?: string | null } }) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [themePrimary, setThemePrimary] = useState(school.themePrimary || "#141f52");
    const [themeSecondary, setThemeSecondary] = useState(school.themeSecondary || "#FF6D1F");

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        setSuccessMessage(null);
        setError(null);
        startTransition(async () => {
            const res = await updateSchoolName(formData);
            if (res?.error) setError(res.error);
            else {
                setSuccessMessage("School profile updated successfully.");
                router.refresh();
            }
        });
    };

    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [currentLogo, setCurrentLogo] = useState(school.logoUrl);

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploadingLogo(true);
        setSuccessMessage(null);
        setError(null);

        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await uploadSchoolLogo(formData);

            if (res.error) {
                setError(res.error);
            } else if (res.url) {
                setCurrentLogo(res.url);
                setSuccessMessage("School logo uploaded and applied across your portal and OMR sheets.");
                router.refresh();
            }
        } catch (err: any) {
            setError(err?.message || "Failed to upload school logo.");
        } finally {
            setIsUploadingLogo(false);
            e.target.value = "";
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {successMessage && (
                <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl animate-in fade-in">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="font-semibold text-sm">{successMessage}</span>
                </div>
            )}
            {error && (
                <div className="flex items-center gap-3 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl animate-in fade-in">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="font-semibold text-sm">{error}</span>
                </div>
            )}

            <div className="mb-6 space-y-3">
                <Label className="font-semibold text-slate-700">Institution Logo</Label>
                <div className="flex items-center gap-6">
                    <div className="h-20 w-20 rounded-2xl border-2 border-slate-100 bg-white overflow-hidden flex items-center justify-center p-2 shadow-sm shrink-0">
                        {currentLogo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={currentLogo} alt="School Logo" className="w-full h-full object-contain" />
                        ) : (
                            <Building2 className="h-8 w-8 text-slate-300" />
                        )}
                    </div>
                    <div className="flex-1 space-y-2">
                        <div className="relative inline-block">
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                                onChange={handleLogoUpload}
                                disabled={isUploadingLogo || isPending}
                            />
                            <Button type="button" variant="outline" className="font-bold relative pointer-events-none" disabled={isUploadingLogo || isPending}>
                                {isUploadingLogo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UploadCloud className="h-4 w-4 mr-2" />}
                                {isUploadingLogo ? "Uploading..." : currentLogo ? "Replace Logo" : "Upload New Logo"}
                            </Button>
                        </div>
                        <p className="text-[11px] font-medium text-slate-400">Supported formats: PNG, JPG, WEBP, SVG (Max 2MB). Used on login, headers, OMR PDF sheets, and Examiner App.</p>
                    </div>
                </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                    <Label htmlFor="schoolName" className="font-semibold text-slate-700">Official School Name</Label>
                    <Input
                        id="schoolName"
                        name="schoolName"
                        defaultValue={school.name}
                        required
                        minLength={3}
                        className="h-11 bg-white border-slate-200 focus-visible:ring-primary"
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="subdomain" className="font-semibold text-slate-700">Portal Subdomain</Label>
                    <div className="flex">
                        <div className="flex items-center justify-center px-4 border border-r-0 border-slate-200 bg-slate-100 rounded-l-md text-slate-500 font-medium text-sm">
                            https://
                        </div>
                        <Input
                            id="subdomain"
                            disabled
                            defaultValue={school.subdomain}
                            className="h-11 rounded-l-none rounded-r-none bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed"
                        />
                        <div className="flex items-center justify-center px-4 border border-l-0 border-slate-200 bg-slate-100 rounded-r-md text-slate-500 font-medium text-sm">
                            .{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}
                        </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium mt-1">Subdomains cannot be changed once registered.</p>
                </div>
            </div>

            <div className="pt-6 border-t border-slate-100">
                <div className="flex items-center gap-2 mb-4">
                    <Palette className="h-5 w-5 text-slate-400" />
                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest">Theme Settings</h3>
                </div>
                {/* Hidden input bridges to transmit selected states natively via NextJS formData parameter loads */}
                <input type="hidden" name="themePrimary" value={themePrimary} />
                <input type="hidden" name="themeSecondary" value={themeSecondary} />

                <div className="grid sm:grid-cols-2 gap-6 bg-slate-50 border border-slate-100 rounded-2xl p-6">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <Label className="font-semibold text-slate-700">Primary Color</Label>
                            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Main Structure</span>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {PRIMARY_COLORS.map(c => (
                                <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => setThemePrimary(c.value)}
                                    title={c.name}
                                    className={`h-8 w-8 rounded-full border shadow-sm transition-all focus:outline-none ${themePrimary === c.value ? 'ring-2 ring-offset-2 ring-primary scale-110 border-transparent shadow-md' : 'border-black/10 hover:scale-105'}`}
                                    style={{ backgroundColor: c.value }}
                                />
                            ))}
                            <div className="relative h-8 w-8 flex items-center justify-center hover:scale-110 transition-all cursor-pointer">
                                <input
                                    type="color"
                                    value={themePrimary}
                                    onChange={(e) => setThemePrimary(e.target.value)}
                                    title="Choose Custom Color"
                                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                />
                                <Pipette
                                    className={`h-6 w-6 transition-all ${!PRIMARY_COLORS.some(c => c.value === themePrimary)
                                            ? 'scale-110 drop-shadow-sm'
                                            : 'text-slate-400 hover:text-slate-600'
                                        }`}
                                    style={{
                                        color: !PRIMARY_COLORS.some(c => c.value === themePrimary) ? themePrimary : undefined
                                    }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <Label className="font-semibold text-slate-700">Secondary Color</Label>
                            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Highlights</span>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {SECONDARY_COLORS.map(c => (
                                <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => setThemeSecondary(c.value)}
                                    title={c.name}
                                    className={`h-8 w-8 rounded-full border shadow-sm transition-all focus:outline-none ${themeSecondary === c.value ? 'ring-2 ring-offset-2 ring-secondary scale-110 border-transparent shadow-md' : 'border-black/10 hover:scale-105'}`}
                                    style={{ backgroundColor: c.value }}
                                />
                            ))}
                            <div className="relative h-8 w-8 flex items-center justify-center hover:scale-110 transition-all cursor-pointer">
                                <input
                                    type="color"
                                    value={themeSecondary}
                                    onChange={(e) => setThemeSecondary(e.target.value)}
                                    title="Choose Custom Color"
                                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                />
                                <Pipette
                                    className={`h-6 w-6 transition-all ${!SECONDARY_COLORS.some(c => c.value === themeSecondary)
                                            ? 'scale-110 drop-shadow-sm'
                                            : 'text-slate-400 hover:text-slate-600'
                                        }`}
                                    style={{
                                        color: !SECONDARY_COLORS.some(c => c.value === themeSecondary) ? themeSecondary : undefined
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
                <Button type="submit" disabled={isPending} className="font-bold px-8">
                    {isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</> : "Save Profile Changes"}
                </Button>
            </div>
        </form>
    );
}
