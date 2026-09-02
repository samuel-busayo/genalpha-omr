import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { apiGet, apiPut } from "@/lib/api";
import { cn } from "@/lib/utils";
import { 
  UserCircle, 
  Loader2, 
  Save, 
  LogOut
} from "lucide-react";

interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export function ProfilePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: ""
  });

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data = await apiGet<UserProfile>("/auth/me");
        setFormData({
          name: data.full_name,
          email: data.email,
          password: "",
          confirmPassword: ""
        });
      } catch (err: any) {
        toast.error(err.message || "Failed to load profile details.");
      } finally {
        setFetching(false);
      }
    };
    loadProfile();
  }, []);

  const passwordStrength = useMemo(() => {
    if (!formData.password) return 0;
    let score = 0;
    if (formData.password.length >= 8) score++;
    if (/[A-Z]/.test(formData.password)) score++;
    if (/[a-z]/.test(formData.password)) score++;
    if (/[0-9]/.test(formData.password)) score++;
    if (/[@$!%*?&]/.test(formData.password)) score++;
    return score;
  }, [formData.password]);

  const strengthLabel = ["Weak", "Fair", "Good", "Strong", "Very Strong", "Excellent"][passwordStrength];
  const strengthColor = [
    "bg-slate-200",
    "bg-rose-500",
    "bg-orange-500",
    "bg-amber-500",
    "bg-emerald-500",
    "bg-blue-500"
  ][passwordStrength];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleLogout = () => {
    localStorage.removeItem("omr_token");
    localStorage.removeItem("omr_access_token");
    localStorage.removeItem("omr_refresh_token");
    localStorage.removeItem("omr_user");
    navigate("/login");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.email.trim()) {
      toast.error("Name and Email are required.");
      return;
    }

    if (formData.password) {
      if (passwordStrength < 5) {
        toast.error("You must use a strong password (at least 8 characters with upper, lower, number, and special character).");
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        toast.error("Passwords do not match.");
        return;
      }
    }

    setLoading(true);

    try {
      const res = await apiPut<{ success: boolean; user: any }>("/auth/me", {
        name: formData.name,
        email: formData.email,
        password: formData.password || undefined
      });

      if (res.success) {
        toast.success("Profile successfully updated!");
        localStorage.setItem("omr_user", JSON.stringify(res.user));
        setFormData(prev => ({ ...prev, password: "", confirmPassword: "" }));
        // Slight delay to reload theme or names
        setTimeout(() => window.location.reload(), 1000);
      } else {
        toast.error("Failed to update profile.");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred during save.");
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <DashboardLayout>
        <div className="h-96 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-10 max-w-2xl mx-auto">
        {/* Header Title */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3">
              <UserCircle className="h-8 w-8 text-primary" /> My Profile
            </h1>
            <p className="text-slate-500 mt-2 font-medium italic">Manage your account identity and security credentials.</p>
          </div>
        </div>

        {/* Form Settings */}
        <Card className="rounded-[2rem] border-slate-100 shadow-sm overflow-hidden text-slate-900">
          <CardHeader className="bg-white border-b px-8 py-6">
            <CardTitle className="text-lg font-black">Personal Information</CardTitle>
            <CardDescription className="font-semibold text-slate-500 italic text-xs">Update your name, email address and security password.</CardDescription>
          </CardHeader>
          <CardContent className="p-8 bg-slate-50/20">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest text-slate-400">Full Name</Label>
                  <Input 
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="h-12 rounded-2xl bg-white border-slate-200 focus:ring-primary shadow-sm"
                    placeholder="e.g. Samuel Adeyemi"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest text-slate-400">Email Address</Label>
                  <Input 
                    name="email"
                    type="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="h-12 rounded-2xl bg-white border-slate-200 focus:ring-primary shadow-sm"
                    placeholder="you@school.edu"
                    required
                  />
                </div>
              </div>

              <div className="pt-4 relative">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-slate-100"></div>
                </div>
                <div className="relative flex justify-start">
                  <span className="bg-slate-50/50 pr-3 text-xs font-black uppercase tracking-widest text-slate-400">
                    Update Security Credentials
                  </span>
                </div>
              </div>

              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex justify-between items-center mb-1">
                    <Label className="text-xs font-black uppercase tracking-widest text-slate-400">New Password</Label>
                    {formData.password && (
                      <span className={cn("text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md", 
                        passwordStrength >= 5 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                      )}>
                        Strength Policy Required
                      </span>
                    )}
                  </div>
                  <PasswordInput 
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    className="h-12 rounded-2xl bg-white border-slate-200 focus:ring-primary shadow-sm"
                    placeholder="Leave blank to keep current"
                  />
                  
                  {formData.password.length > 0 && (
                    <div className="pt-2 animate-in fade-in slide-in-from-top-1 duration-300">
                      <div className="flex justify-between items-center mb-1.5 px-1">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Strength: {strengthLabel}</span>
                        <span className="text-[10px] font-black text-slate-400">{passwordStrength}/5 Checks</span>
                      </div>
                      <div className="flex gap-1 h-1.5">
                        {[1, 2, 3, 4, 5].map((idx) => (
                          <div 
                            key={idx}
                            className={cn(
                              "flex-1 rounded-full transition-all duration-500",
                              idx <= passwordStrength ? strengthColor : "bg-slate-100"
                            )}
                          />
                        ))}
                      </div>
                      <p className="text-[9px] text-slate-400 mt-2 italic font-medium leading-relaxed">
                        Password must contain 8+ characters, including uppercase, lowercase, numbers, and symbols.
                      </p>
                    </div>
                  )}
                </div>

                {formData.password.length > 0 && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-top-4 duration-300">
                    <Label className="text-xs font-black uppercase tracking-widest text-slate-400">Confirm Password</Label>
                    <PasswordInput 
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className={cn(
                        "h-12 rounded-2xl bg-white border-slate-200 focus:ring-primary shadow-sm",
                        formData.confirmPassword && formData.password !== formData.confirmPassword && "border-rose-300 focus:ring-rose-200"
                      )}
                      placeholder="Re-enter new password"
                    />
                    {formData.confirmPassword && formData.password !== formData.confirmPassword && (
                      <p className="text-[10px] text-rose-500 font-bold uppercase tracking-tight ml-1 animate-pulse">Passwords do not match</p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row gap-4 items-center justify-between">
                <Button 
                  type="submit" 
                  disabled={loading || !formData.name.trim() || !formData.email.trim() || (formData.password.length > 0 && passwordStrength < 5)} 
                  className="w-full sm:w-auto h-12 px-8 rounded-2xl font-black uppercase tracking-widest text-xs bg-primary hover:opacity-90 text-white transition-all shadow-md active:scale-95 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving Changes...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" /> Save Profile
                    </>
                  )}
                </Button>

                <Button 
                  type="button"
                  variant="ghost"
                  onClick={handleLogout}
                  className="w-full sm:w-auto h-12 px-6 rounded-2xl font-bold text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all text-xs uppercase tracking-widest"
                >
                  <LogOut className="mr-2 h-4 w-4" /> Sign Out
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
