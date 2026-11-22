"use client";

import React, { useState } from "react";
import { 
    Search, 
    ChevronRight, 
    TrendingUp, 
    Users, 
    GraduationCap, 
    Calendar,
    ArrowUpRight,
    ArrowDownRight,
    Activity,
    School as SchoolIcon,
    BarChart3
} from "lucide-react";
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSearchParams, useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { suspendSchool, unsuspendSchool } from "@/app/actions/control-room";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";

interface SchoolAnalytics {
    id: string;
    name: string;
    subdomain: string;
    email: string;
    suspensionCount: number;
    createdAt: Date;
    status: string;
    studentsCount: number;
    teachersCount: number;
    classesCount: number;
    growth: number; // Percent growth this month
    activeUsers7d: number; // Active in last 7 days
}

export function AnalyticsClient({ schools }: { schools: SchoolAnalytics[] }) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const initialSearch = searchParams.get("search") || "";
    const [searchQuery, setSearchQuery] = useState(initialSearch);
    const [selectedSchool, setSelectedSchool] = useState<SchoolAnalytics | null>(null);
    const [isUpdating, setIsUpdating] = useState<string | null>(null);
    const [suspendModalOpen, setSuspendModalOpen] = useState(false);
    const [suspensionReason, setSuspensionReason] = useState("");
    const [schoolToSuspend, setSchoolToSuspend] = useState<SchoolAnalytics | null>(null);

    const handleToggleStatus = async (school: SchoolAnalytics) => {
        if (school.status === "ACTIVE") {
            setSchoolToSuspend(school);
            setSuspendModalOpen(true);
            return;
        }

        // Unsuspension logic (can be simple confirm)
        if (!confirm(`Are you sure you want to unsuspend ${school.name}?`)) return;

        setIsUpdating(school.id);
        try {
            const result = await unsuspendSchool(school.id);
            if (result.success) {
                toast.success(`School activated successfully`);
                router.refresh();
            } else {
                toast.error(result.error || "Failed to update status");
            }
        } catch (err) {
            toast.error("An unexpected error occurred");
        } finally {
            setIsUpdating(null);
        }
    };

    const handleSuspendSubmit = async () => {
        if (!schoolToSuspend) return;
        setIsUpdating(schoolToSuspend.id);
        
        try {
            const result = await suspendSchool(schoolToSuspend.id, suspensionReason);
            if (result.success) {
                toast.success(`${schoolToSuspend.name} has been suspended.`);
                setSuspendModalOpen(false);
                setSuspensionReason("");
                setSchoolToSuspend(null);
                router.refresh();
            } else {
                toast.error(result.error || "Failed to suspend school.");
            }
        } catch (err) {
            toast.error("An unexpected error occurred");
        } finally {
            setIsUpdating(null);
        }
    };

    const filteredSchools = schools.filter(s => 
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.subdomain.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const totalStudents = schools.reduce((acc, s) => acc + s.studentsCount, 0);
    const averageGrowth = schools.length > 0 ? schools.reduce((acc, s) => acc + s.growth, 0) / schools.length : 0;

    return (
        <div className="space-y-8 animate-in fade-in duration-500 pb-20">
            {/* Modal for Detailed Breakdown */}
            <Dialog open={!!selectedSchool} onOpenChange={(open: boolean) => !open && setSelectedSchool(null)}>
                <DialogContent className="sm:max-w-[600px] h-[90vh] bg-white rounded-3xl border-none shadow-2xl p-0 overflow-hidden flex flex-col">
                    {selectedSchool && (
                        <div className="flex flex-col h-full">
                            {/* Modal Header with Gradient */}
                            <div className="bg-primary p-8 text-white relative shrink-0">
                                <div className="absolute top-0 right-0 p-8 opacity-20">
                                    <BarChart3 className="h-24 w-24" />
                                </div>
                                <div className="relative z-10">
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className={cn(
                                            "px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase",
                                            selectedSchool.status === "ACTIVE" ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
                                        )}>
                                            {selectedSchool.status}
                                        </div>
                                        <span className="text-white/60 text-xs font-bold uppercase tracking-wider">School Identity</span>
                                    </div>
                                    <DialogTitle className="text-3xl font-black tracking-tight uppercase leading-tight text-white">
                                        {selectedSchool.name}
                                    </DialogTitle>
                                    <DialogDescription className="sr-only">
                                        Detailed analytical breakdown for {selectedSchool.name}
                                    </DialogDescription>
                                    <p className="text-primary-foreground/70 font-mono text-sm mt-1">{selectedSchool.subdomain}.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}</p>
                                </div>
                            </div>

                            {/* Detailed List - Scrollable */}
                            <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-thin scrollbar-thumb-slate-200">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-y-8 gap-x-12">
                                    <div className="col-span-full border-b pb-2">
                                        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Core Registration Details</h3>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Date of Registration</p>
                                        <p className="text-sm font-bold text-slate-900">{new Date(selectedSchool.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Period Since Activation</p>
                                        <p className="text-sm font-bold text-slate-900 capitalize">{formatDistanceToNow(new Date(selectedSchool.createdAt))} ago</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">School Email Address</p>
                                        <p className="text-sm font-bold text-slate-900 truncate">{selectedSchool.email}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Domain Name</p>
                                        <p className="text-sm font-bold text-primary">{selectedSchool.subdomain}.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Number of Users</p>
                                        <p className="text-sm font-bold text-slate-900">{selectedSchool.studentsCount + selectedSchool.teachersCount} Registered</p>
                                    </div>
                                    <div className="col-span-full border-b pb-2 pt-4">
                                        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">System Footprint</h3>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Classes/Arms Created</p>
                                        <p className="text-sm font-bold text-slate-900">{selectedSchool.classesCount} Active Nodes</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Registered Students</p>
                                        <p className="text-sm font-bold text-slate-900">{selectedSchool.studentsCount} Students</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Registered Examiners</p>
                                        <p className="text-sm font-bold text-slate-900">{selectedSchool.teachersCount} Examiners</p>
                                    </div>
                                    <div className="col-span-full border-b pb-2 pt-4">
                                        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Security & Engagement</h3>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Suspension Log</p>
                                        <div className="flex items-center gap-2">
                                            <span className={cn(
                                                "text-sm font-bold",
                                                selectedSchool.suspensionCount > 0 ? "text-rose-600" : "text-emerald-600"
                                            )}>
                                                {selectedSchool.suspensionCount} Times Suspended
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="p-6 border-t bg-slate-50/50 flex justify-end shrink-0">
                                <Button onClick={() => setSelectedSchool(null)} className="rounded-xl px-12 font-black uppercase tracking-widest text-[11px] h-12 shadow-lg shadow-primary/20">
                                    Close Breakdown
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Suspension Feedback Modal */}
            <Dialog open={suspendModalOpen} onOpenChange={setSuspendModalOpen}>
                <DialogContent className="sm:max-w-[425px] bg-white rounded-3xl p-6">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-xl font-black text-rose-600 uppercase tracking-tight">
                            <ShieldAlert className="h-6 w-6" />
                            Suspend Portal Action
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 font-medium pt-2">
                            You are about to suspend access for <strong className="text-slate-800">{schoolToSuspend?.name}</strong>. Access will be blocked immediately.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="reason" className="text-xs font-black uppercase tracking-widest text-slate-500">
                                Suspension Feedback Reason
                            </Label>
                            <Textarea 
                                id="reason" 
                                placeholder="e.g. Failure to pay subscription fees within 30 days." 
                                className="resize-none h-24 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all"
                                value={suspensionReason}
                                onChange={(e) => setSuspensionReason(e.target.value)}
                            />
                            <p className="text-[10px] text-rose-600 font-bold uppercase tracking-tight">
                                * This specific reason will be visible to their School Admins upon login attempt.
                            </p>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="ghost" onClick={() => setSuspendModalOpen(false)} className="rounded-xl font-bold uppercase tracking-widest text-[10px]">Cancel</Button>
                        <Button 
                            variant="destructive" 
                            onClick={handleSuspendSubmit} 
                            disabled={!suspensionReason.trim() || !!isUpdating} 
                            className="font-black uppercase tracking-widest text-[11px] rounded-xl h-11 px-6 shadow-lg shadow-rose-200"
                        >
                            {isUpdating ? "Processing..." : "Confirm Suspension"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-slate-900 focus:outline-none">
                        Client <span className="text-primary">Analytics</span>
                    </h1>
                    <p className="text-slate-500 mt-1 font-medium italic">Deep-dive into school performance and usage metrics.</p>
                </div>
                
                <div className="relative w-full md:w-72 group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                    <Input 
                        placeholder="Search school name..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10 h-10 bg-white border-slate-200 rounded-xl shadow-sm focus:ring-primary/20"
                    />
                </div>
            </div>

            {/* Quick Summary Grid */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card className="border-none shadow-md overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                        <TrendingUp className="h-16 w-16" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-slate-400">Avg. Growth Rate</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2">
                            <span className="text-3xl font-black text-slate-900">{averageGrowth.toFixed(1)}%</span>
                            <div className="flex items-center gap-0.5 text-emerald-500 text-xs font-bold bg-emerald-50 px-1.5 py-0.5 rounded-full">
                                <ArrowUpRight className="h-3 w-3" />
                                {averageGrowth > 0 ? "Up" : "Steady"}
                            </div>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium mt-1">Relative to last calendar month</p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-md overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                        <Activity className="h-16 w-16" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-slate-400">Total Ecosystem Size</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2">
                            <span className="text-3xl font-black text-slate-900">{(totalStudents + (schools.reduce((acc, s) => acc + s.teachersCount, 0))).toLocaleString()}</span>
                            <span className="text-xs font-bold text-slate-400">Users</span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium mt-1">Cross-platform total user records</p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-md overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                        <div className="h-4 w-4 bg-primary/20 rounded-full animate-ping" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-slate-400">System Activity</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2">
                            <span className="text-3xl font-black text-emerald-600 italic">Robust</span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium mt-1">Latency: 24ms (Region: West Africa)</p>
                    </CardContent>
                </Card>
            </div>

            {/* School Analytics Breakdown */}
            <div className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                    <SchoolIcon className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-bold text-slate-800">Individual School Performance</h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredSchools.map((school) => (
                        <Card 
                            key={school.id} 
                            className="bg-white border-slate-100 hover:border-primary/30 shadow-sm hover:shadow-xl transition-all duration-300 group cursor-pointer group flex flex-col h-full"
                        >
                            <CardHeader className="pb-4">
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <CardTitle className="text-base font-black text-slate-900 group-hover:text-primary transition-colors line-clamp-1 uppercase">
                                            {school.name}
                                        </CardTitle>
                                        <p className="text-[10px] font-mono text-slate-400 lowercase">{school.subdomain}.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}</p>
                                    </div>
                                    <div 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleStatus(school);
                                        }}
                                        className={cn(
                                            "px-2 py-1 rounded-md text-[9px] font-black tracking-widest uppercase cursor-pointer hover:scale-110 transition-transform active:scale-95",
                                            school.status === "ACTIVE" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600",
                                            isUpdating === school.id && "opacity-50 pointer-events-none"
                                        )}
                                        title={`Switch to ${school.status === "ACTIVE" ? "Suspended" : "Active"}`}
                                    >
                                        {isUpdating === school.id ? "..." : school.status}
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="flex flex-col flex-1 gap-6">
                                {/* Stats Grid in Card */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Students</p>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xl font-black text-slate-800">{school.studentsCount}</span>
                                            <GraduationCap className="h-3.5 w-3.5 text-slate-300" />
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Growth</p>
                                        <div className={cn(
                                            "flex items-center gap-1 font-black text-sm",
                                            school.growth >= 0 ? "text-emerald-600" : "text-rose-600"
                                        )}>
                                            {school.growth >= 0 ? <TrendingUp className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                                            {Math.abs(school.growth)}%
                                        </div>
                                    </div>
                                </div>

                                {/* Active Users Pill */}
                                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                        <span className="text-[11px] font-bold text-slate-600">Active (7d)</span>
                                    </div>
                                    <span className="text-xs font-black text-slate-800">{school.activeUsers7d} Users</span>
                                </div>

                                <div className="mt-auto space-y-3 pt-2">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                                        <span className="flex items-center gap-1">
                                            <Calendar className="h-3 w-3" />
                                            Since {formatDistanceToNow(new Date(school.createdAt))}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Users className="h-3 w-3" />
                                            {school.teachersCount + school.studentsCount} total
                                        </span>
                                    </div>
                                    <Button 
                                        onClick={() => setSelectedSchool(school)}
                                        className="w-full bg-slate-50 hover:bg-primary hover:text-white text-slate-600 font-black text-[11px] uppercase tracking-widest border-none h-10 group-hover:shadow-md transition-all"
                                    >
                                        Detailed breakdown <ChevronRight className="ml-2 h-3 w-3" />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                {filteredSchools.length === 0 && (
                    <div className="p-20 text-center bg-white rounded-3xl border border-dashed border-slate-200">
                        <BarChart3 className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                        <h3 className="text-lg font-bold text-slate-900">No schools match your search</h3>
                        <p className="text-slate-500 text-sm mt-1">Try a different school name or subdomain.</p>
                        <Button variant="outline" className="mt-6 rounded-xl hover:bg-slate-50" onClick={() => setSearchQuery("")}>
                            Clear search
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}
