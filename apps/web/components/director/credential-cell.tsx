"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Eye,
    EyeOff,
    Copy,
    Check,
    KeyRound,
    Mail,
    RefreshCw,
    Loader2,
    ClipboardCheck,
} from "lucide-react";
import { toast } from "sonner";
import { directorSetStaffPassword } from "@/app/actions/director-oversight";

interface StaffCredentialControlsProps {
    userId: string;
    staffName: string;
    staffRoleLabel: string;
    campusName: string;
    email: string;
    initialPassword: string | null;
    initialIsLegacy?: boolean;
    mustChangePassword?: boolean;
    compact?: boolean;
    onPasswordUpdated?: (userId: string, newPassword: string) => void;
}

export function StaffCredentialControls({
    userId,
    staffName,
    staffRoleLabel,
    campusName,
    email,
    initialPassword,
    mustChangePassword = false,
    compact = false,
    onPasswordUpdated,
}: StaffCredentialControlsProps) {
    const [password, setPassword] = useState<string | null>(initialPassword);
    const [visible, setVisible] = useState(false);
    const [copiedField, setCopiedField] = useState<"email" | "pw" | "both" | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [customPassword, setCustomPassword] = useState("");
    const [requireChange, setRequireChange] = useState(false);
    const [saving, setSaving] = useState(false);

    const copyText = async (text: string, field: "email" | "pw" | "both", label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedField(field);
            toast.success(`${label} copied to clipboard`);
            setTimeout(() => setCopiedField(null), 1800);
        } catch {
            toast.error("Unable to copy to clipboard");
        }
    };

    const handleSavePassword = async (autoGenerate = false) => {
        if (!autoGenerate && customPassword.trim().length < 6) {
            toast.error("Please enter at least 6 characters, or click Auto-Generate.");
            return;
        }
        setSaving(true);
        try {
            const res = await directorSetStaffPassword({
                userId,
                customPassword: autoGenerate ? undefined : customPassword.trim(),
                requireChangeOnLogin: requireChange,
            });
            if (!res.success || !res.password) {
                toast.error(res.error || "Failed to update password");
                return;
            }
            setPassword(res.password);
            setVisible(true);
            setCustomPassword("");
            setModalOpen(false);
            onPasswordUpdated?.(userId, res.password);
            toast.success(`Password updated for ${staffName}`);
        } catch (err: any) {
            toast.error(err.message || "Failed to update password");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-1.5">
            {/* Email Row */}
            <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-700 truncate max-w-[210px]" title={email}>
                    {email}
                </span>
                <button
                    type="button"
                    onClick={() => copyText(email, "email", "Email")}
                    className="p-1 rounded-md text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
                    title="Copy email"
                >
                    {copiedField === "email" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                        <Copy className="w-3.5 h-3.5" />
                    )}
                </button>
            </div>

            {/* Password Row */}
            <div className="flex items-center gap-1.5 flex-wrap">
                <KeyRound className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {password ? (
                    <>
                        <code className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-800 tracking-wide">
                            {visible ? password : "••••••••••"}
                        </code>
                        <button
                            type="button"
                            onClick={() => setVisible((v) => !v)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            title={visible ? "Hide password" : "Show password"}
                        >
                            {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => copyText(password, "pw", "Password")}
                            className="p-1 rounded-md text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
                            title="Copy password"
                        >
                            {copiedField === "pw" ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                                <Copy className="w-3.5 h-3.5" />
                            )}
                        </button>
                        {!compact && (
                            <button
                                type="button"
                                onClick={() =>
                                    copyText(
                                        `Campus: ${campusName}\nName: ${staffName}\nEmail: ${email}\nPassword: ${password}`,
                                        "both",
                                        "Login credentials"
                                    )
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-primary bg-primary/10 hover:bg-primary/15 transition-colors"
                                title="Copy full login credentials"
                            >
                                <ClipboardCheck className="w-3 h-3" />
                                {copiedField === "both" ? "Copied" : "Copy Login"}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                            title="Change or regenerate password"
                        >
                            <RefreshCw className="w-2.5 h-2.5" />
                            Reset
                        </button>
                    </>
                ) : (
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] italic text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            Encrypted Hash (Pre-Vault)
                        </span>
                        <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm transition-colors"
                        >
                            <KeyRound className="w-3 h-3" />
                            Set / Reveal
                        </button>
                    </div>
                )}

                {mustChangePassword && (
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                        Temp
                    </span>
                )}
            </div>

            {/* Set / Reset Password Dialog */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="sm:max-w-[440px] rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-lg font-extrabold">
                            <KeyRound className="w-5 h-5 text-primary" />
                            Set / Reset Staff Password
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Update login credentials for <strong>{staffName}</strong> ({staffRoleLabel} •{" "}
                            {campusName}). Once set, this password stays visible to you in the Director
                            Portal.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="p-3 rounded-xl bg-muted/50 border border-border/60 text-xs space-y-1">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Login Email:</span>
                                <span className="font-mono font-semibold text-foreground">{email}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Campus:</span>
                                <span className="font-semibold text-foreground">{campusName}</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-bold">New Custom Password</Label>
                            <Input
                                type="text"
                                value={customPassword}
                                onChange={(e) => setCustomPassword(e.target.value)}
                                placeholder="Enter custom password (min 6 chars)"
                                className="h-10 rounded-xl font-mono text-sm"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Or click <strong>Auto-Generate Strong Password</strong> below to create a
                                secure password immediately.
                            </p>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={requireChange}
                                onChange={(e) => setRequireChange(e.target.checked)}
                                className="rounded border-slate-300"
                            />
                            Prompt user to change password on next login
                        </label>
                    </div>

                    <DialogFooter className="flex flex-col sm:flex-row gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={saving}
                            onClick={() => handleSavePassword(true)}
                            className="rounded-xl text-xs font-bold"
                        >
                            {saving ? (
                                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                            ) : (
                                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                            )}
                            Auto-Generate Strong Password
                        </Button>
                        <Button
                            type="button"
                            disabled={saving || customPassword.trim().length < 6}
                            onClick={() => handleSavePassword(false)}
                            className="rounded-xl text-xs font-bold"
                        >
                            {saving && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                            Save Custom Password
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

