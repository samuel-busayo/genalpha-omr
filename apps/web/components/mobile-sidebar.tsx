"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Sidebar } from "./sidebar";
import { Menu } from "lucide-react";
import { Button } from "./ui/button";

export function MobileSidebar({
    role,
    schoolLogoUrl,
}: {
    role: "admin" | "director" | "examiner" | "super" | "guest" | string;
    schoolLogoUrl?: string | null;
}) {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);

    // Close navigation drawer automatically whenever a mobile route link is followed
    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden shrink-0">
                    <Menu className="h-5 w-5" />
                    <span className="sr-only">Toggle navigation menu</span>
                </Button>
            </SheetTrigger>
            <SheetContent
                side="left"
                className="p-0 w-64 bg-primary border-r-0 text-white [&>button]:text-white [&>button]:opacity-90 [&>button]:hover:opacity-100"
            >
                <div className="h-full [&>div]:w-full [&>div>button]:hidden">
                    <Sidebar role={role} schoolLogoUrl={schoolLogoUrl} />
                </div>
            </SheetContent>
        </Sheet>
    );
}
