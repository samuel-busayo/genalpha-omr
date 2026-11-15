"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Building2,
    Palette,
    UploadCloud,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Sparkles,
    Lock,
    Globe
} from "lucide-react";
import { updateDirectorSettings, uploadDirectorLogo } from "@/app/actions/director";
import { useRouter } from "next/navigation";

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
    { name: "Blue", value: "#1d4ed8" },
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
    { name: "Crimson", value: "#dc2626" },
    { name: "Teal", value: "#0d9488" },
    { name: "Slate", value: "#0f172a" }
];

interface SettingsClientProps {
    group: {
        id: string;
        name: string;
        subdomain: string;
        logoUrl: string | null;
        themePrimary: string | null;
        themeSecondary: string | null;
        maxCampuses: number;
    };
}

export function SettingsClient({ group }: SettingsClientProps) {
    const router = useRouter();
    const [name, setName] = useState(group.name);
    const [themePrimary, setThemePrimary] = useState(group.themePrimary || "#141f52");
    const [themeSecondary, setThemeSecondary] = useState(group.themeSecondary || "#FF6D1F");
    const [logoUrl, setLogoUrl] = useState<string | null>(group.logoUrl);

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const handleSaveGeneral = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        setIsSaving(true);

        try {
            const res = await updateDirectorSettings({
                name,
                themePrimary,
                themeSecondary,
                logoUrl: logoUrl || undefined
            });

            if (!res.success) {
                setMessage({ type: "error", text: res.error || "Failed to update settings" });
                return;
            }

            setMessage({
                type: "success",
                text: "Platform settings and brand styling successfully updated across all campuses!"
            });
            router.refresh();
        } catch (err: any) {
            setMessage({ type: "error", text: err.message || "Failed to save settings" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploadingLogo(true);
        setMessage(null);

        const formData = new FormData();
        formData.append("file", file);

        try {
            const res = await uploadDirectorLogo(formData);
            if (!res.success) {
                setMessage({ type: "error", text: res.error || "Failed to upload logo" });
                return;
            }

            setLogoUrl(res.logoUrl || null);
            setMessage({
                type: "success",
                text: "Logo updated and synchronized to all operational campuses!"
            });
            router.refresh();
        } catch (err: any) {
            setMessage({ type: "error", text: err.message || "Failed to upload logo" });
        } finally {
            setIsUploadingLogo(false);
        }
    };

    return (
        <div className="p-6 md:p-8 space-y-8 max-w-5xl mx-auto animate-in fade-in duration-300">
            {/* Top Header */}
            <div className="pb-6 border-b border-border/60">
                <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
                    Institution Branding & Settings
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                    Manage top-level institutional identity. All updates cascade automatically to all member campuses.
                </p>
            </div>

            {/* Notification Alert */}
            {message && (
                <div 
                    className={`p-4 rounded-xl text-xs flex items-center gap-2.5 border ${
                        message.type === "success" 
                            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                    }`}
                >
                    {message.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{message.text}</span>
                </div>
            )}

            {/* Unified Branding Form */}
            <form onSubmit={handleSaveGeneral} className="space-y-8">
                {/* Institution Name & Subdomain */}
                <Card className="rounded-2xl border-border/60 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                            <Building2 className="w-4 h-4 text-primary" />
                            Institutional Identity
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                            The registered umbrella name for all campuses and branches.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="instName" className="text-xs font-semibold">
                                Institution Name
                            </Label>
                            <Input
                                id="instName"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="rounded-xl"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold flex items-center justify-between">
                                <span>Institutional Subdomain</span>
                                <span className="text-[11px] text-muted-foreground flex items-center gap-1 font-normal">
                                    <Lock className="w-3 h-3 text-muted-foreground" /> Managed by Platform SuperAdmin
                                </span>
                            </Label>
                            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-muted/60 border border-border/60 font-mono text-xs text-foreground">
                                <Globe className="w-4 h-4 text-primary" />
                                <span>https://</span>
                                <strong className="text-primary">{group.subdomain}</strong>
                                <span>.schmgtportal.com</span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                This single subdomain serves as the unified entry point for all campuses in your group.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                {/* Crest / Logo Uploader */}
                <Card className="rounded-2xl border-border/60 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                            <UploadCloud className="w-4 h-4 text-primary" />
                            Official Crest & Emblem
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                            Upload your school emblem. This appears on portal navigation bars and cross-campus headers.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex flex-col sm:flex-row items-center gap-6 p-4 rounded-xl bg-muted/30 border border-border/50">
                            <div className="relative w-24 h-24 rounded-2xl border-2 border-border/80 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                {logoUrl ? (
                                    <Image
                                        src={logoUrl}
                                        alt="School Logo"
                                        fill
                                        className="object-contain p-2"
                                    />
                                ) : (
                                    <Building2 className="w-10 h-10 text-muted-foreground/40" />
                                )}
                            </div>

                            <div className="space-y-2 text-center sm:text-left">
                                <label className="inline-block">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        className="hidden"
                                        onChange={handleLogoUpload}
                                        disabled={isUploadingLogo}
                                    />
                                    <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-colors">
                                        {isUploadingLogo ? (
                                            <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                Uploading...
                                            </>
                                        ) : (
                                            <>
                                                <UploadCloud className="w-3.5 h-3.5" />
                                                Choose New Crest File
                                            </>
                                        )}
                                    </span>
                                </label>
                                <p className="text-[11px] text-muted-foreground">
                                    PNG, JPG, or SVG. Maximum file size: 2MB. Transparent background recommended.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Color Scheme */}
                <Card className="rounded-2xl border-border/60 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                            <Palette className="w-4 h-4 text-primary" />
                            Theme Palette & Accents
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                            Set your school&apos;s brand colors. Applied to banners, sidebar accents, and buttons.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* Primary Color */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-semibold">Primary Color (Headers & Sidebar)</Label>
                                <div className="flex items-center gap-2">
                                    <div 
                                        className="w-5 h-5 rounded-full border border-border" 
                                        style={{ backgroundColor: themePrimary }}
                                    />
                                    <span className="text-xs font-mono text-muted-foreground">{themePrimary}</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                                {PRIMARY_COLORS.map((col) => (
                                    <button
                                        key={col.value}
                                        type="button"
                                        onClick={() => setThemePrimary(col.value)}
                                        className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
                                            themePrimary.toLowerCase() === col.value.toLowerCase()
                                                ? "border-primary scale-110 ring-2 ring-primary/30"
                                                : "border-transparent"
                                        }`}
                                        style={{ backgroundColor: col.value }}
                                        title={col.name}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Secondary Color */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-semibold">Secondary Accent (Badges & Highlights)</Label>
                                <div className="flex items-center gap-2">
                                    <div 
                                        className="w-5 h-5 rounded-full border border-border" 
                                        style={{ backgroundColor: themeSecondary }}
                                    />
                                    <span className="text-xs font-mono text-muted-foreground">{themeSecondary}</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                                {SECONDARY_COLORS.map((col) => (
                                    <button
                                        key={col.value}
                                        type="button"
                                        onClick={() => setThemeSecondary(col.value)}
                                        className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
                                            themeSecondary.toLowerCase() === col.value.toLowerCase()
                                                ? "border-primary scale-110 ring-2 ring-primary/30"
                                                : "border-transparent"
                                        }`}
                                        style={{ backgroundColor: col.value }}
                                        title={col.name}
                                    />
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Submit Action */}
                <div className="flex items-center justify-end gap-3 pt-2">
                    <Button
                        type="submit"
                        disabled={isSaving}
                        className="rounded-xl px-6 h-11 font-semibold shadow-sm"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Synchronizing Brand Settings...
                            </>
                        ) : (
                            "Save & Synchronize All Campuses"
                        )}
                    </Button>
                </div>
            </form>
        </div>
    );
}

