"use client";

import React from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfirmModalProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
    title: string;
    description: string;
    confirmText?: string;
    cancelText?: string;
    variant?: "default" | "destructive" | "success";
    isLoading?: boolean;
}

export function ConfirmModal({
    isOpen,
    onOpenChange,
    onConfirm,
    title,
    description,
    confirmText = "Confirm",
    cancelText = "Cancel",
    variant = "default",
    isLoading = false,
}: ConfirmModalProps) {
    const renderIcon = () => {
        switch (variant) {
            case "destructive":
                return <AlertTriangle className="h-6 w-6 text-rose-600" />;
            case "success":
                return <CheckCircle2 className="h-6 w-6 text-emerald-600" />;
            default:
                return <Info className="h-6 w-6 text-blue-600" />;
        }
    };

    const getHeaderBg = () => {
        switch (variant) {
            case "destructive":
                return "bg-rose-50 border-rose-100";
            case "success":
                return "bg-emerald-50 border-emerald-100";
            default:
                return "bg-blue-50 border-blue-100";
        }
    };

    const getConfirmBtnClass = () => {
        switch (variant) {
            case "destructive":
                return "bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold h-11 px-5";
            case "success":
                return "bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold h-11 px-5";
            default:
                return "bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold h-11 px-5";
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[480px] bg-white rounded-3xl p-0 border-none shadow-2xl overflow-hidden">
                <div className={cn("p-6 border-b flex items-center gap-3", getHeaderBg())}>
                    <div className="p-2 bg-white rounded-xl shadow-sm shrink-0">
                        {renderIcon()}
                    </div>
                    <div>
                        <DialogTitle className="text-lg font-black text-slate-900 leading-tight">{title}</DialogTitle>
                    </div>
                </div>

                <div className="p-6">
                    <DialogDescription className="text-sm font-semibold text-slate-500 leading-relaxed italic">
                        {description}
                    </DialogDescription>
                </div>

                <DialogFooter className="p-6 bg-slate-50 border-t flex flex-col-reverse sm:flex-row gap-3 justify-end">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                        className="rounded-xl h-11 px-5 font-bold"
                        disabled={isLoading}
                    >
                        {cancelText}
                    </Button>
                    <Button
                        type="button"
                        onClick={() => {
                            onConfirm();
                        }}
                        className={getConfirmBtnClass()}
                        disabled={isLoading}
                    >
                        {confirmText}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
