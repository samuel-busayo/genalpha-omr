"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Building2,
    MapPin,
    Mail,
    Phone,
    Quote,
    Plus,
    Trash2,
    Save,
    RotateCcw,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Sparkles,
    UploadCloud,
} from "lucide-react";
import { updateSchoolInfo, uploadSchoolLogo } from "@/app/actions/admin";

interface SchoolInfoData {
    id: string;
    name: string;
    displayTitle: string;
    subdomain: string;
    logoUrl: string | null;
    isMultiCampus: boolean;
    address: string;
    email: string;
    phone: string;
    slogan: string;
    themePrimary: string;
}

function parsePhoneContacts(raw: string): string[] {
    const items = (raw || "")
        .split(/[,;\n|]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    return items.length > 0 ? items : [""];
}

export function SchoolInfoForm({ school }: { school: SchoolInfoData }) {
    const router = useRouter();

    const [savedSnapshot, setSavedSnapshot] = useState({
        address: (school.address || "").trim(),
        email: (school.email || "").trim(),
        phone: parsePhoneContacts(school.phone).filter(Boolean).join(", "),
        slogan: (school.slogan || "").trim(),
    });

    const [address, setAddress] = useState(school.address || "");
    const [email, setEmail] = useState(school.email || "");
    const [phoneContacts, setPhoneContacts] = useState<string[]>(() =>
        parsePhoneContacts(school.phone)
    );
    const [slogan, setSlogan] = useState(school.slogan || "");
    const [currentLogo, setCurrentLogo] = useState<string | null>(school.logoUrl);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);

    const [isSaving, setIsSaving] = useState(false);
    const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploadingLogo(true);
        setStatus(null);
        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await uploadSchoolLogo(formData);
            if (res.error) {
                setStatus({ type: "error", text: res.error });
            } else if (res.url) {
                setCurrentLogo(res.url);
                setStatus({
                    type: "success",
                    text: "School logo uploaded and applied across your portal and OMR sheets.",
                });
                router.refresh();
            }
        } catch (err: any) {
            setStatus({
                type: "error",
                text: err?.message || "Failed to upload school logo.",
            });
        } finally {
            setIsUploadingLogo(false);
            e.target.value = "";
        }
    };

    const normalizedPhones = phoneContacts.map((p) => p.trim()).filter(Boolean);
    const serializedPhone = normalizedPhones.join(", ");

    const hasChanges =
        address.trim() !== savedSnapshot.address ||
        email.trim() !== savedSnapshot.email ||
        serializedPhone !== savedSnapshot.phone ||
        slogan.trim() !== savedSnapshot.slogan;

    const handleAddPhone = () => {
        setPhoneContacts((prev) => [...prev, ""]);
        setStatus(null);
    };

    const handlePhoneChange = (idx: number, val: string) => {
        setPhoneContacts((prev) => prev.map((item, i) => (i === idx ? val : item)));
        setStatus(null);
    };

    const handleRemovePhone = (idx: number) => {
        setPhoneContacts((prev) => {
            const next = prev.filter((_, i) => i !== idx);
            return next.length > 0 ? next : [""];
        });
        setStatus(null);
    };

    const handleReset = () => {
        setAddress(savedSnapshot.address);
        setEmail(savedSnapshot.email);
        setPhoneContacts(parsePhoneContacts(savedSnapshot.phone));
        setSlogan(savedSnapshot.slogan);
        setStatus(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setStatus(null);

        try {
            const res = await updateSchoolInfo({
                address,
                email,
                phone: serializedPhone,
                slogan,
            });

            if (res.error) {
                setStatus({ type: "error", text: res.error });
            } else {
                const updatedPhones = parsePhoneContacts(serializedPhone)
                    .filter(Boolean)
                    .join(", ");
                setSavedSnapshot({
                    address: address.trim(),
                    email: email.trim(),
                    phone: updatedPhones,
                    slogan: slogan.trim(),
                });
                setPhoneContacts(parsePhoneContacts(updatedPhones));
                setStatus({
                    type: "success",
                    text: "School information updated successfully.",
                });
                router.refresh();
            }
        } catch (err: any) {
            setStatus({
                type: "error",
                text: err?.message || "Unexpected error saving school information.",
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7 border-slate-200/80 shadow-xs rounded-2xl overflow-hidden bg-white">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                            <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-bold text-slate-900">
                                Contact &amp; Identity Profile
                            </CardTitle>
                            <CardDescription className="text-xs text-slate-500">
                                Used across OMR examination sheets, official reports, and institutional headers.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-6">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {status && (
                            <div
                                className={`flex items-center gap-2.5 p-3.5 rounded-xl text-sm font-medium border ${
                                    status.type === "success"
                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                        : "bg-rose-50 text-rose-800 border-rose-200"
                                }`}
                            >
                                {status.type === "success" ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                ) : (
                                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                                )}
                                <span>{status.text}</span>
                            </div>
                        )}

                        <div className="space-y-2">
                            <Label
                                htmlFor="school-slogan"
                                className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5"
                            >
                                <Quote className="h-3.5 w-3.5 text-slate-500" />
                                School Slogan / Motto
                            </Label>
                            <Input
                                id="school-slogan"
                                value={slogan}
                                onChange={(e) => {
                                    setSlogan(e.target.value);
                                    setStatus(null);
                                }}
                                placeholder="e.g. Excellence, Integrity & Innovation"
                                maxLength={160}
                                className="h-11 rounded-xl border-slate-200 focus-visible:ring-slate-900"
                            />
                            <p className="text-[11px] text-slate-500">
                                Appears below your school name on printed OMR sheets and institutional documents.
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label
                                htmlFor="school-address"
                                className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5"
                            >
                                <MapPin className="h-3.5 w-3.5 text-slate-500" />
                                Location Address
                            </Label>
                            <Textarea
                                id="school-address"
                                value={address}
                                onChange={(e) => {
                                    setAddress(e.target.value);
                                    setStatus(null);
                                }}
                                placeholder="e.g. 24 Independence Way, Victoria Island, Lagos"
                                rows={3}
                                className="rounded-xl border-slate-200 focus-visible:ring-slate-900 resize-none"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label
                                htmlFor="school-email"
                                className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5"
                            >
                                <Mail className="h-3.5 w-3.5 text-slate-500" />
                                School Email Address
                            </Label>
                            <Input
                                id="school-email"
                                type="email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    setStatus(null);
                                }}
                                placeholder="e.g. info@schoolname.edu"
                                className="h-11 rounded-xl border-slate-200 focus-visible:ring-slate-900"
                            />
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                    <Phone className="h-3.5 w-3.5 text-slate-500" />
                                    School Phone Contacts
                                </Label>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleAddPhone}
                                    className="h-8 text-xs font-bold rounded-lg border-slate-200 gap-1"
                                >
                                    <Plus className="h-3.5 w-3.5" /> Add Contact
                                </Button>
                            </div>

                            <div className="space-y-2.5">
                                {phoneContacts.map((phoneVal, idx) => (
                                    <div key={idx} className="flex items-center gap-2">
                                        <Input
                                            type="tel"
                                            value={phoneVal}
                                            onChange={(e) => handlePhoneChange(idx, e.target.value)}
                                            placeholder={
                                                idx === 0
                                                    ? "Primary contact line (e.g. +234 800 123 4567)"
                                                    : `Additional phone contact #${idx + 1}`
                                            }
                                            aria-label={`Phone contact ${idx + 1}`}
                                            className="h-11 rounded-xl border-slate-200 focus-visible:ring-slate-900 font-mono text-sm"
                                        />
                                        {phoneContacts.length > 1 && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleRemovePhone(idx)}
                                                aria-label={`Remove phone contact ${idx + 1}`}
                                                className="h-11 w-11 shrink-0 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <p className="text-[11px] text-slate-500">
                                Add main reception, examination office, or admissions hotlines.
                            </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleReset}
                                disabled={isSaving || !hasChanges}
                                className="rounded-xl gap-2 text-xs font-bold border-slate-200"
                            >
                                <RotateCcw className="h-3.5 w-3.5" /> Reset Changes
                            </Button>

                            <Button
                                type="submit"
                                disabled={isSaving || !hasChanges}
                                className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white gap-2 font-bold px-5 h-10"
                            >
                                {isSaving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4" />
                                )}
                                {isSaving ? "Saving Info..." : "Save School Info"}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Card className="lg:col-span-5 border-slate-200/80 shadow-xs rounded-2xl overflow-hidden bg-slate-50/70">
                <CardHeader className="pb-3 border-b border-slate-200/70 bg-white">
                    <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-amber-500" /> Live Letterhead Preview
                        </CardTitle>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
                            {school.subdomain}
                        </span>
                    </div>
                </CardHeader>
                <CardContent className="p-6 space-y-5">
                    <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                        <div className="border-b border-slate-200 pb-3 flex items-start gap-3">
                            {currentLogo && (
                                <div className="h-14 w-14 rounded-xl border border-slate-200 bg-white p-1 flex items-center justify-center overflow-hidden shrink-0">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={currentLogo}
                                        alt={`${school.displayTitle} Logo`}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            )}
                            <div className="min-w-0 flex-1">
                                <div
                                    className="inline-block h-1.5 w-12 rounded-full mb-2"
                                    style={{ backgroundColor: school.themePrimary || "#0f172a" }}
                                />
                                <h3 className="text-base font-black uppercase tracking-tight text-slate-900">
                                    {school.displayTitle}
                                </h3>
                                <p className="text-xs italic text-slate-600 mt-0.5">
                                    {slogan.trim()
                                        ? `"${slogan.trim()}"`
                                        : "No school slogan/motto set yet"}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2.5 text-xs text-slate-600">
                            <div className="flex items-start gap-2.5">
                                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                                <span className={address.trim() ? "text-slate-700" : "text-slate-400 italic"}>
                                    {address.trim() || "Location address not set"}
                                </span>
                            </div>

                            <div className="flex items-start gap-2.5">
                                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                                <span className={email.trim() ? "text-slate-700 font-medium" : "text-slate-400 italic"}>
                                    {email.trim() || "School email address not set"}
                                </span>
                            </div>

                            <div className="flex items-start gap-2.5">
                                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                                <div className="flex flex-wrap gap-1.5">
                                    {normalizedPhones.length > 0 ? (
                                        normalizedPhones.map((num, idx) => (
                                            <span
                                                key={idx}
                                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold"
                                            >
                                                {num}
                                            </span>
                                        ))
                                    ) : (
                                        <span className="text-slate-400 italic">
                                            No phone contacts added
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {!school.isMultiCampus ? (
                        <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800">School Logo</p>
                                <p className="text-[11px] text-slate-500">
                                    PNG, JPG, WEBP, or SVG (Max 2MB).
                                </p>
                            </div>
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                    className="hidden"
                                    onChange={handleLogoUpload}
                                    disabled={isUploadingLogo}
                                />
                                {isUploadingLogo ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <UploadCloud className="h-3.5 w-3.5" />
                                )}
                                {isUploadingLogo
                                    ? "Uploading..."
                                    : currentLogo
                                      ? "Change Logo"
                                      : "Upload Logo"}
                            </label>
                        </div>
                    ) : (
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                            Your school logo and brand colors are managed centrally by your{" "}
                            <strong className="text-slate-700">School Director</strong> and applied automatically to all campuses.
                        </p>
                    )}

                    {!school.isMultiCampus && (
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                            Need to update your school name or theme colors? Visit{" "}
                            <a
                                href="/admin/settings"
                                className="font-semibold text-slate-800 underline underline-offset-2 hover:text-slate-950"
                            >
                                Portal Settings
                            </a>
                            .
                        </p>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
