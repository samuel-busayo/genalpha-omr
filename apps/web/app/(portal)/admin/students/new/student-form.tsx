"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { addStudent } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
    CheckCircle2, 
    AlertCircle, 
    Loader2, 
    RefreshCw, 
    UserPlus, 
    GraduationCap, 
    Users, 
    ShieldCheck, 
    Info, 
    ExternalLink,
    ListFilter
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type ClassOption = { id: string; name: string };
type ArmOption = { id: string; name: string; classId: string };

interface FormProps {
    classes: ClassOption[];
    allArms: ArmOption[];
}

export function StudentRegistrationForm({ classes, allArms }: FormProps) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successData, setSuccessData] = useState<{ studentId: string; admissionNumber: string } | null>(null);

    // Form State
    const [admissionId, setAdmissionId] = useState("");
    const [enrollDate, setEnrollDate] = useState("");
    const [selectedClassId, setSelectedClassId] = useState("");
    const [selectedArmId, setSelectedArmId] = useState("NONE");

    // Section headers
    const SectionHeader = ({ icon: Icon, title, desc }: { icon: any, title: string, desc?: string }) => (
        <div className="mb-6 border-b border-slate-100 pb-3 flex items-center gap-3">
            <div className="p-2 bg-primary/10 text-primary rounded-lg">
                <Icon className="h-4 w-4" />
            </div>
            <div>
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">{title}</h3>
                {desc && <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">{desc}</p>}
            </div>
        </div>
    );

    useEffect(() => {
        // Initial setup
        const today = new Date().toISOString().split('T')[0] || "";
        setEnrollDate(today);
        
        // We'll leave admissionId empty to let backend generate 0001 format 
        // unless the user starts typing. We'll show a placeholder.
    }, []);

    // Filter arms based on selected class
    const filteredArms = allArms.filter(arm => arm.classId === selectedClassId);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setLoading(true);
        setError(null);

        const formData = new FormData(e.currentTarget);
        
        try {
            const res = await addStudent(formData);
            
            if (res?.error) {
                setError(res.error as string);
                setLoading(false);
            } else if (res?.success) {
                setSuccessData({ 
                    studentId: res.studentId as string, 
                    admissionNumber: res.admissionNumber as string 
                });
                setLoading(false);
            }
        } catch (err: any) {
            setError("A critical error occurred connecting to the backend.");
            setLoading(false);
        }
    }

    const resetForNew = () => {
        setSuccessData(null);
        setError(null);
        // "Remember Last Selection": We do NOT reset selectedClassId or selectedArmId
    };

    if (successData) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-center animate-in fade-in zoom-in duration-500 bg-emerald-50/20 rounded-3xl border-2 border-dashed border-emerald-100">
                <div className="h-20 w-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mb-6 shadow-xl shadow-emerald-200 ring-8 ring-emerald-50">
                    <CheckCircle2 className="h-10 w-10" />
                </div>
                <h2 className="text-3xl font-black text-slate-900 mb-2">Registration Complete</h2>
                <p className="text-slate-500 max-w-md mb-8 font-medium">
                    Candidate <span className="text-primary font-bold">#{successData.admissionNumber}</span> has been registered for OMR examinations.
                </p>
                
                <div className="grid sm:grid-cols-3 gap-3 w-full max-w-xl">
                    <Button onClick={resetForNew} className="bg-primary hover:bg-primary/90 text-white font-bold h-12 rounded-xl border-b-4 border-primary/70 active:border-b-0 transition-all">
                        <UserPlus className="mr-2 h-4 w-4"/> Add Another
                    </Button>
                    <Button variant="outline" asChild className="font-bold h-12 rounded-xl border-slate-200 bg-white">
                        <Link href={`/admin/students/profile/${successData.studentId}`}>
                            <ExternalLink className="mr-2 h-4 w-4"/> View Profile
                        </Link>
                    </Button>
                    <Button variant="outline" asChild className="font-bold h-12 rounded-xl border-slate-200 bg-white">
                        <Link href="/admin/students">
                            <ListFilter className="mr-2 h-4 w-4"/> Student List
                        </Link>
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-8">
            {error && (
                <div className="bg-rose-50 border-2 border-rose-100 text-rose-700 p-4 rounded-2xl flex items-center gap-4 animate-in slide-in-from-top-2">
                    <div className="h-10 w-10 bg-rose-100 rounded-full flex items-center justify-center shrink-0">
                        <AlertCircle className="h-6 w-6 text-rose-600" />
                    </div>
                    <span className="font-bold text-sm">{error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* SECTION A: Candidate Biodata */}
                <div className="space-y-6 bg-slate-50/40 p-8 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                    <SectionHeader icon={Users} title="Candidate Biodata" desc="Minimal Exam Identity Details" />
                    <div className="grid gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="fullName" className="text-xs font-black text-slate-500 uppercase tracking-widest">Full Name *</Label>
                            <Input id="fullName" name="fullName" required placeholder="e.g. Chinedu Emeka Okafor" className="h-12 bg-white rounded-xl border-slate-200 focus:ring-indigo-500 font-medium" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="sex" className="text-xs font-black text-slate-500 uppercase tracking-widest">Sex *</Label>
                                <select id="sex" name="sex" required className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium shadow-sm cursor-pointer">
                                    <option value="">Select...</option>
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                </select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="enrollmentDate" className="text-xs font-black text-slate-500 uppercase tracking-widest">Enrollment Date *</Label>
                                <Input id="enrollmentDate" name="enrollmentDate" type="date" required value={enrollDate} onChange={e => setEnrollDate(e.target.value)} className="h-12 bg-white rounded-xl border-slate-200 focus:ring-indigo-500" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* SECTION B: Academic Placement & Exam ID */}
                <div className="space-y-6 bg-slate-50/40 p-8 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                    <SectionHeader icon={GraduationCap} title="Class & Exam Placement" desc="Class, Class Arm & Candidate ID" />
                    <div className="grid gap-6">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="classId" className="text-xs font-black text-slate-500 uppercase tracking-widest">Class *</Label>
                                <select 
                                    name="classId" 
                                    required 
                                    value={selectedClassId}
                                    onChange={(e) => {
                                        setSelectedClassId(e.target.value);
                                        setSelectedArmId("NONE");
                                    }}
                                    className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-bold shadow-sm cursor-pointer"
                                >
                                    <option value="" disabled>Select Class</option>
                                    {classes.map((cls) => (
                                        <option key={cls.id} value={cls.id}>{cls.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="classArmId" className="text-xs font-black text-slate-500 uppercase tracking-widest">Class Arm</Label>
                                <select 
                                    name="classArmId"
                                    value={selectedArmId}
                                    onChange={(e) => setSelectedArmId(e.target.value)}
                                    disabled={!selectedClassId}
                                    className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50 disabled:bg-slate-50"
                                >
                                    <option value="NONE">General / None</option>
                                    {filteredArms.map((arm) => (
                                        <option key={arm.id} value={arm.id}>{arm.name}</option>
                                    ))}
                                </select>
                                {!selectedClassId && <p className="text-[9px] text-amber-600 font-bold mt-1 uppercase tracking-tight">Select a class first</p>}
                            </div>
                        </div>

                        <div className="space-y-2 pt-4 border-t border-slate-100">
                            <Label htmlFor="admissionNumber" className="text-xs font-black text-slate-500 uppercase tracking-widest flex justify-between">
                                <span>Candidate / Exam ID</span>
                                <span className="text-[10px] font-bold text-slate-400 normal-case">Auto-generated for OMR sheets & barcodes if left blank</span>
                            </Label>
                            <Input 
                                id="admissionNumber" 
                                name="admissionNumber" 
                                value={admissionId} 
                                onChange={e => setAdmissionId(e.target.value)}
                                placeholder="Leave blank for AUTO (e.g. STD/26/0001)"
                                className="h-12 bg-white rounded-xl border-slate-200 focus:ring-indigo-500 font-mono text-xs font-bold" 
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex bg-white/80 backdrop-blur-md items-center sticky bottom-6 p-4 border border-slate-200 mt-10 justify-between rounded-2xl shadow-2xl z-20">
                <div className="flex items-center gap-2 px-2">
                    <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Drafting active profile</p>
                </div>
                <div className="flex gap-4">
                    <Button type="button" variant="ghost" className="font-bold text-slate-500 hover:bg-slate-100 h-12 rounded-xl px-6" asChild>
                        <Link href="/admin/students">Cancel</Link>
                    </Button>
                    <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-white shadow-xl shadow-primary/30 font-black px-10 h-12 rounded-xl border-b-4 border-primary/70 active:border-b-0 transition-all flex items-center">
                        {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <><UserPlus className="mr-2 h-5 w-5" /> Enrol Student</>}
                    </Button>
                </div>
            </div>
        </form>
    );
}
