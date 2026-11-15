"use client";

import React, { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Plus, Building2, User, Mail, Shield, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { createCampus } from "@/app/actions/director";
import { useRouter } from "next/navigation";

interface AddCampusDialogProps {
    quotaReached: boolean;
    maxCampuses: number;
    currentCount: number;
}

export function AddCampusDialog({ quotaReached, maxCampuses, currentCount }: AddCampusDialogProps) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [campusName, setCampusName] = useState("");
    const [adminName, setAdminName] = useState("");
    const [adminEmail, setAdminEmail] = useState("");
    const [adminPassword, setAdminPassword] = useState("");
    const [roleTitle, setRoleTitle] = useState("Principal");

    const SUGGESTIONS = [
        "Primary Section",
        "Secondary Section",
        "Junior High Section",
        "Senior High Section",
        "Nursery & Primary",
        "Main Branch"
    ];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);

        try {
            const res = await createCampus({
                campusName,
                adminName,
                adminEmail,
                adminPassword,
                roleTitle
            });

            if (!res.success) {
                setError(res.error || "Failed to create campus");
                return;
            }

            // Reset and close
            setCampusName("");
            setAdminName("");
            setAdminEmail("");
            setAdminPassword("");
            setRoleTitle("Principal");
            setOpen(false);
            router.refresh();
        } catch (err: any) {
            setError(err.message || "An unexpected error occurred");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button 
                    disabled={quotaReached}
                    className="rounded-xl shadow-sm h-10 font-semibold"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    Provision Campus
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[75vh] flex flex-col p-0 gap-0 overflow-hidden rounded-2xl border-border bg-background">
                <DialogHeader className="p-6 pb-4 border-b border-border/40 shrink-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-1">
                        <Building2 className="w-5 h-5" />
                    </div>
                    <DialogTitle className="text-xl font-bold">
                        Provision New Campus
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Create an autonomous academic branch (e.g. Primary or Secondary section) and appoint its head administrator.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    {error && (
                        <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs flex items-center gap-2 shrink-0">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                        {/* Campus Name */}
                        <div className="space-y-1.5">
                            <Label htmlFor="campusName" className="text-xs font-semibold">
                                Campus / Section Name <span className="text-rose-500">*</span>
                            </Label>
                            <Input
                                id="campusName"
                                required
                                placeholder="e.g. Secondary Section or Primary Campus"
                                value={campusName}
                                onChange={(e) => setCampusName(e.target.value)}
                                className="rounded-xl"
                            />
                            {/* Quick Suggestions */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {SUGGESTIONS.map((sug) => (
                                    <button
                                        key={sug}
                                        type="button"
                                        onClick={() => setCampusName(sug)}
                                        className="text-[11px] px-2 py-0.5 rounded-full bg-muted hover:bg-primary/10 hover:text-primary transition-colors border border-border/60 text-muted-foreground"
                                    >
                                        + {sug}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="border-t border-border/60 pt-3">
                            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                                <Shield className="w-3.5 h-3.5 text-primary" />
                                Primary Campus Administrator
                            </p>

                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="adminName" className="text-xs font-semibold">
                                            Administrator Name <span className="text-rose-500">*</span>
                                        </Label>
                                        <Input
                                            id="adminName"
                                            required
                                            placeholder="e.g. Dr. Jane Smith"
                                            value={adminName}
                                            onChange={(e) => setAdminName(e.target.value)}
                                            className="rounded-xl"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="roleTitle" className="text-xs font-semibold">
                                            Official Role Title
                                        </Label>
                                        <Input
                                            id="roleTitle"
                                            placeholder="e.g. Principal / Exam Coordinator"
                                            value={roleTitle}
                                            onChange={(e) => setRoleTitle(e.target.value)}
                                            className="rounded-xl"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="adminEmail" className="text-xs font-semibold">
                                        Administrator Email (Login ID) <span className="text-rose-500">*</span>
                                    </Label>
                                    <Input
                                        id="adminEmail"
                                        type="email"
                                        required
                                        placeholder="principal.secondary@institution.com"
                                        value={adminEmail}
                                        onChange={(e) => setAdminEmail(e.target.value)}
                                        className="rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="adminPassword" className="text-xs font-semibold">
                                        Initial Temporary Password <span className="text-rose-500">*</span>
                                    </Label>
                                    <PasswordInput
                                        id="adminPassword"
                                        required
                                        placeholder="Enter secure initial password"
                                        value={adminPassword}
                                        onChange={(e) => setAdminPassword(e.target.value)}
                                        className="rounded-xl"
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        A welcome notification email with login credentials will be dispatched to this email.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-4 px-6 border-t border-border/60 bg-muted/30 dark:bg-muted/10 flex items-center justify-end gap-3 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="rounded-xl"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={isLoading}
                            className="rounded-xl shadow-sm"
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Provisioning Campus...
                                </>
                            ) : (
                                "Confirm & Create Campus"
                            )}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
