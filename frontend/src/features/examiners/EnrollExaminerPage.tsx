import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPost } from "@/lib/api";
import { 
  CheckCircle2, 
  Loader2, 
  UserPlus, 
  Clipboard, 
  Check, 
  ArrowLeft
} from "lucide-react";

export function EnrollExaminerPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [successData, setSuccessData] = useState<{ temp_password: string; user: { full_name: string; email: string } } | null>(null);
  const [copied, setCopied] = useState(false);

  // Form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      toast.error("Full name and email are required.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        email: email.trim(),
        role: "examiner"
      };

      const res = await apiPost<any>("/users", payload);
      setSuccessData({
        temp_password: res.temp_password,
        user: res.user
      });
      toast.success("Examiner registered successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to create examiner.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!successData) return;
    navigator.clipboard.writeText(successData.temp_password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const resetForm = () => {
    setSuccessData(null);
    setFullName("");
    setEmail("");
  };

  if (successData) {
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto mt-10">
          <div className="flex flex-col items-center justify-center p-12 text-center animate-in fade-in zoom-in duration-500 bg-emerald-50/20 rounded-[2.5rem] border-2 border-dashed border-emerald-100">
            <div className="h-20 w-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mb-6 shadow-xl shadow-emerald-200 ring-8 ring-emerald-50">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            
            <h2 className="text-3xl font-black text-slate-900 mb-2">Examiner Onboarded</h2>
            
            <p className="text-slate-500 max-w-md mb-8 font-medium">
              Staff credentials created for <span className="text-slate-800 font-extrabold">{successData.user.full_name}</span>. Provide this temporary password to log in via the marker application.
            </p>

            <div className="w-full max-w-sm bg-slate-100 border border-slate-200 rounded-2xl p-6 mb-8 relative">
              <span className="text-[9px] uppercase tracking-widest font-black text-slate-400 mb-2 block">Temporary Password</span>
              <div className="flex items-center justify-center gap-3">
                <code className="text-2xl font-mono font-black text-primary tracking-wider">
                  {successData.temp_password}
                </code>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={copyToClipboard}
                  className="h-8 w-8 text-slate-400 hover:text-primary hover:bg-white"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Clipboard className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
              <Button onClick={resetForm} className="flex-1 bg-primary hover:opacity-90 text-white font-bold h-12 rounded-xl transition-all">
                <UserPlus className="mr-2 h-4 w-4"/> Onboard Another
              </Button>
              <Button variant="outline" onClick={() => navigate("/examiners")} className="flex-1 font-bold h-12 rounded-xl border-slate-200 bg-white">
                Back to Registry
              </Button>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-3xl mx-auto pb-12">
        {/* Page title */}
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate("/examiners")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Registry
          </button>
        </div>

        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-3xl font-black tracking-tight text-slate-900">Add New Examiner</h2>
          <p className="text-slate-500 mt-1 font-medium italic">Onboard OMR scan grading officers and configure system logins.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 max-w-xl bg-white p-8 rounded-3xl border border-slate-100 shadow-sm text-slate-800">
          <div className="space-y-5">
            {/* Full name */}
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-xs font-black text-slate-500 uppercase tracking-widest">Full Name *</Label>
              <Input 
                id="fullName" 
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Dr. Samuel Adeyemi" 
                required 
                className="h-12 bg-white rounded-xl border-slate-200 focus:ring-primary" 
              />
            </div>

            {/* Email Address */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs font-black text-slate-500 uppercase tracking-widest">Email Address *</Label>
              <Input 
                id="email" 
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. s.adeyemi@school.com" 
                required 
                className="h-12 bg-white rounded-xl border-slate-200 focus:ring-primary" 
              />
              <p className="text-[10px] text-slate-400 font-bold tracking-tight uppercase">This email will serve as the examiner's username for OMR mobile scan uploads.</p>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 flex items-center justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => navigate("/examiners")} className="font-bold text-slate-500 h-12 rounded-xl px-6">
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-primary hover:opacity-90 text-white shadow-md font-bold px-10 h-12 rounded-xl active:scale-95 transition-all flex items-center">
              {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <><UserPlus className="mr-2 h-5 w-5" /> Add Examiner</>}
            </Button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
