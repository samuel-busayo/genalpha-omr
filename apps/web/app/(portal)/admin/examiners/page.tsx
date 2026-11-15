"use client";

import { useEffect, useState, useTransition } from "react";
import {
    UserCheck,
    Plus,
    Trash2,
    KeyRound,
    Eye,
    EyeOff,
    Copy,
    Check,
    Search,
    Loader2,
    ShieldCheck,
    Smartphone,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    getExaminers,
    createExaminer,
    resetExaminerPassword,
    deleteExaminer,
} from "@/app/actions/omr";

export default function AdminExaminersPage() {
    const [examiners, setExaminers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [isPending, startTransition] = useTransition();

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [middleName, setMiddleName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [gender, setGender] = useState("Male");
    const [examinerCode, setExaminerCode] = useState("");
    const [password, setPassword] = useState("");
    const [formError, setFormError] = useState<string | null>(null);

    const [createdCredentials, setCreatedCredentials] = useState<{
        name: string;
        email: string;
        examinerCode: string;
        password: string;
    } | null>(null);

    const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const loadData = async () => {
        setLoading(true);
        const res = await getExaminers();
        if (res.success) {
            setExaminers(res.examiners || []);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        startTransition(async () => {
            const res = await createExaminer({
                firstName,
                lastName,
                middleName,
                email,
                phone,
                gender,
                examinerCode,
                password,
            });
            if (!res.success) {
                setFormError(res.error || "Failed to enroll examiner");
                return;
            }
            if (res.examiner) {
                setCreatedCredentials({
                    name: res.examiner.name,
                    email: res.examiner.email,
                    examinerCode: res.examiner.examinerCode,
                    password: res.examiner.generatedPassword,
                });
            }
            setFirstName("");
            setLastName("");
            setMiddleName("");
            setEmail("");
            setPhone("");
            setExaminerCode("");
            setPassword("");
            await loadData();
        });
    };

    const handleResetPassword = (userId: string, name: string) => {
        startTransition(async () => {
            const res = await resetExaminerPassword(userId);
            if (res.success && res.newPassword) {
                alert(`New password for ${name}: ${res.newPassword}`);
                await loadData();
            }
        });
    };

    const handleDelete = (userId: string, name: string) => {
        if (!confirm(`Are you sure you want to remove examiner "${name}"?`)) return;
        startTransition(async () => {
            const res = await deleteExaminer(userId);
            if (res.success) {
                await loadData();
            }
        });
    };

    const copyText = (text: string, key: string) => {
        navigator.clipboard.writeText(text);
        setCopiedId(key);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const filtered = examiners.filter((ex) => {
        const q = search.toLowerCase();
        return (
            ex.name.toLowerCase().includes(q) ||
            ex.email.toLowerCase().includes(q) ||
            ex.examinerCode.toLowerCase().includes(q)
        );
    });

    return (
        <div className="space-y-6 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Smartphone className="h-3 w-3" /> OMR App Provisioning
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        OMR Examiners Registry
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Enroll and manage authorized examiners who sign in to the GenAlpha OMR Desktop & Android App to scan and sync bubble sheets.
                    </p>
                </div>
                <Button
                    onClick={() => {
                        setCreatedCredentials(null);
                        setShowCreateModal(true);
                    }}
                    className="rounded-xl font-bold text-xs uppercase tracking-wider h-11 px-5 shrink-0"
                >
                    <Plus className="h-4 w-4 mr-1.5" /> Enroll Examiner
                </Button>
            </div>

            {/* Search & Stats Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative max-w-md w-full">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <Input
                        placeholder="Search by name, email, or Examiner Code (e.g. EXM-2026)..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10 bg-white rounded-xl"
                    />
                </div>
                <div className="text-xs font-bold text-slate-500">
                    Showing <span className="text-slate-900">{filtered.length}</span> of{" "}
                    <span className="text-slate-900">{examiners.length}</span> enrolled examiners
                </div>
            </div>

            {/* Examiners Table */}
            <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
                    <CardTitle className="text-base font-black text-slate-900">
                        Authorized OMR Examiners
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Examiners can log into both the Examiner Dashboard and the Mobile OMR Examiner App using either their Email or Examiner Code.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold">
                            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading examiners...
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="p-12 text-center space-y-3">
                            <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                                <UserCheck className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900">No Examiners Found</h3>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                Enroll your first OMR Examiner to issue login credentials for the GenAlpha OMR Examiner App.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/40">
                                        <th className="py-3.5 px-5">Examiner</th>
                                        <th className="py-3.5 px-4">Examiner Code (App ID)</th>
                                        <th className="py-3.5 px-4">App Password</th>
                                        <th className="py-3.5 px-4">Assigned Exams</th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {filtered.map((ex) => {
                                        const isVisible = !!visiblePasswords[ex.id];
                                        return (
                                            <tr key={ex.id} className="hover:bg-slate-50/70 transition-colors">
                                                <td className="py-4 px-5">
                                                    <div className="font-bold text-slate-900 text-sm">{ex.name}</div>
                                                    <div className="text-slate-500 font-medium">{ex.email}</div>
                                                    {ex.phone && (
                                                        <div className="text-[11px] text-slate-400">{ex.phone}</div>
                                                    )}
                                                </td>
                                                <td className="py-4 px-4">
                                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold">
                                                        <span>{ex.examinerCode}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => copyText(ex.examinerCode, `code-${ex.id}`)}
                                                            className="text-indigo-500 hover:text-indigo-800"
                                                            title="Copy Examiner Code"
                                                        >
                                                            {copiedId === `code-${ex.id}` ? (
                                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-4">
                                                    {ex.revealedPassword ? (
                                                        <div className="inline-flex items-center gap-2 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 font-mono">
                                                            <span>
                                                                {isVisible ? ex.revealedPassword : "••••••••••"}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setVisiblePasswords((prev) => ({
                                                                        ...prev,
                                                                        [ex.id]: !prev[ex.id],
                                                                    }))
                                                                }
                                                                className="text-slate-500 hover:text-slate-900"
                                                            >
                                                                {isVisible ? (
                                                                    <EyeOff className="h-3.5 w-3.5" />
                                                                ) : (
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400 italic">Encrypted</span>
                                                    )}
                                                </td>
                                                <td className="py-4 px-4">
                                                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-bold">
                                                        {ex.assignedExamsCount} Exam{ex.assignedExamsCount !== 1 ? "s" : ""}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-5 text-right">
                                                    <div className="inline-flex items-center gap-2">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => handleResetPassword(ex.userId, ex.name)}
                                                            disabled={isPending}
                                                            className="h-8 text-xs font-bold rounded-lg"
                                                        >
                                                            <KeyRound className="h-3.5 w-3.5 mr-1" /> Reset Key
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => handleDelete(ex.userId, ex.name)}
                                                            disabled={isPending}
                                                            className="h-8 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Enroll Examiner Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-black text-slate-900">
                                    Enroll OMR Examiner
                                </h2>
                                <p className="text-xs text-slate-500 font-medium">
                                    Create credentials for the GenAlpha OMR Examiner App & Web Portal.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
                            >
                                ✕
                            </button>
                        </div>

                        {createdCredentials ? (
                            <div className="p-6 space-y-5">
                                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                                    <div className="flex items-center gap-2 font-black text-sm">
                                        <ShieldCheck className="h-5 w-5 text-emerald-600" />
                                        Examiner Enrolled Successfully!
                                    </div>
                                    <p className="text-xs text-emerald-700">
                                        Share these credentials with the examiner to log in to the GenAlpha OMR Examiner App.
                                    </p>
                                </div>

                                <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-semibold">Examiner Name:</span>
                                        <span className="font-bold text-slate-900">{createdCredentials.name}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-semibold">Email Address:</span>
                                        <span className="font-mono font-bold text-slate-900">{createdCredentials.email}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-semibold">Examiner Code (App ID):</span>
                                        <span className="font-mono font-black text-indigo-700">
                                            {createdCredentials.examinerCode}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-semibold">Temporary Password:</span>
                                        <span className="font-mono font-black text-emerald-700">
                                            {createdCredentials.password}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2">
                                    <Button
                                        type="button"
                                        onClick={() => {
                                            setCreatedCredentials(null);
                                            setShowCreateModal(false);
                                        }}
                                        className="rounded-xl font-bold text-xs"
                                    >
                                        Done
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleCreate} className="p-6 space-y-4">
                                {formError && (
                                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                                        {formError}
                                    </div>
                                )}

                                <div className="grid sm:grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">First Name *</Label>
                                        <Input
                                            required
                                            value={firstName}
                                            onChange={(e) => setFirstName(e.target.value)}
                                            placeholder="e.g. Samuel"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Surname / Last Name *</Label>
                                        <Input
                                            required
                                            value={lastName}
                                            onChange={(e) => setLastName(e.target.value)}
                                            placeholder="e.g. Adeyemi"
                                        />
                                    </div>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Email Address *</Label>
                                        <Input
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="examiner@school.edu"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Phone Number</Label>
                                        <Input
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            placeholder="+234..."
                                        />
                                    </div>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Custom Examiner Code (Optional)</Label>
                                        <Input
                                            value={examinerCode}
                                            onChange={(e) => setExaminerCode(e.target.value)}
                                            placeholder="Auto-generated if blank"
                                            className="font-mono uppercase"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Initial Password (Optional)</Label>
                                        <Input
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Auto-generated if blank"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setShowCreateModal(false)}
                                        className="rounded-xl text-xs font-bold"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={isPending}
                                        className="rounded-xl text-xs font-bold"
                                    >
                                        {isPending ? (
                                            <>
                                                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Enrolling...
                                            </>
                                        ) : (
                                            "Enroll Examiner"
                                        )}
                                    </Button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

