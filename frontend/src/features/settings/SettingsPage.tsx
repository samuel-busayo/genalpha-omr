import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { 
  Building2, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle, 
  UploadCloud, 
  Loader2, 
  Palette 
} from "lucide-react";

const PRIMARY_COLORS = [
  { name: "Navy Blue", value: "#141f52" },
  { name: "Slate", value: "#0f172a" },
  { name: "Ocean", value: "#0369a1" },
  { name: "Indigo", value: "#3730a3" },
  { name: "Violet", value: "#5b21b6" },
  { name: "Crimson", value: "#881337" },
  { name: "Emerald", value: "#064e3b" },
  { name: "Forest", value: "#14532d" },
  { name: "Teal", value: "#0f766e" },
  { name: "Cyan", value: "#0e7490" },
  { name: "Blue", value: "#1d4ed8" },
  { name: "Fuchsia", value: "#86198f" },
  { name: "Rose", value: "#9f1239" },
  { name: "Ruby", value: "#7f1d1d" },
  { name: "Brown", value: "#78350f" },
  { name: "Bronze", value: "#713f12" },
  { name: "Olive", value: "#3f6212" },
  { name: "Pine", value: "#1e3a8a" },
  { name: "Charcoal", value: "#1f2937" },
  { name: "Midnight", value: "#020617" }
];

const SECONDARY_COLORS = [
  { name: "Orange", value: "#FF6D1F" },
  { name: "Amber", value: "#f59e0b" },
  { name: "Yellow", value: "#eab308" },
  { name: "Emerald", value: "#10b981" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Violet", value: "#8b5cf6" },
  { name: "Pink", value: "#ec4899" },
  { name: "Rose", value: "#f43f5e" },
  { name: "Crimson", value: "#dc2626" },
  { name: "Rust", value: "#b45309" },
  { name: "Deep Red", value: "#991b1b" },
  { name: "Dark Purple", value: "#4c1d95" },
  { name: "Mahogany", value: "#701a75" },
  { name: "Forest", value: "#065f46" },
  { name: "Midnight Blue", value: "#1e3a8a" },
  { name: "Dark Bronze", value: "#854d0e" },
  { name: "Plum", value: "#7e22ce" },
  { name: "Slate", value: "#0f172a" },
  { name: "Navy Blue", value: "#141f52" },
  { name: "Dark", value: "#09090b" }
];

interface TenantInfo {
  is_school: boolean;
  name: string;
  slug: string;
  logo_url?: string | null;
  theme_primary?: string | null;
  theme_secondary?: string | null;
  address?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [schoolName, setSchoolName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [themePrimary, setThemePrimary] = useState("#141f52");
  const [themeSecondary, setThemeSecondary] = useState("#FF6D1F");
  const [address, setAddress] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  
  const [selectedLogoFile, setSelectedLogoFile] = useState<File | null>(null);

  useEffect(() => {
    const fetchSettings = async () => {
      const token = localStorage.getItem("omr_token");
      if (!token) {
        navigate("/login");
        return;
      }

      try {
        const res = await fetch("/api/v1/auth/tenant-info", {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data: TenantInfo = await res.json();
          setSchoolName(data.name || "");
          setSubdomain(data.slug || "");
          setLogoUrl(data.logo_url || null);
          setThemePrimary(data.theme_primary || "#141f52");
          setThemeSecondary(data.theme_secondary || "#FF6D1F");
          setAddress(data.address || "");
          setContactEmail(data.contact_email || "");
          setContactPhone(data.contact_phone || "");
        }
      } catch (err) {
        console.error("Failed to load school settings", err);
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [navigate]);

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    
    setError(null);
    setSuccess(false);

    if (!file.type.startsWith("image/")) {
      setError("Logo must be an image file.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Logo size cannot exceed 2MB.");
      return;
    }

    setSelectedLogoFile(file);
    setLogoUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError(null);

    const token = localStorage.getItem("omr_token");

    // 1. Upload Logo if a new one was selected
    if (selectedLogoFile) {
      const formData = new FormData();
      formData.append("logo", selectedLogoFile);

      try {
        const logoRes = await fetch("/api/v1/tenants/logo", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`
          },
          body: formData
        });

        const logoResult = await logoRes.json();
        if (!logoRes.ok) {
          setError(logoResult.error?.message || "Logo upload failed");
          setSaving(false);
          return;
        }
      } catch (err) {
        console.error(err);
        setError("An error occurred during logo upload.");
        setSaving(false);
        return;
      }
    }

    // 2. Save profile settings
    const payload = {
      name: schoolName,
      theme_primary: themePrimary,
      theme_secondary: themeSecondary,
      address: address.trim() || null,
      contact_email: contactEmail.trim() || null,
      contact_phone: contactPhone.trim() || null,
    };

    try {
      const res = await fetch("/api/v1/tenants/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (res.ok) {
        setSuccess(true);
        // Reload page to re-trigger HSL CSS variable injection in Layout
        window.location.reload();
      } else {
        setError(result.error?.message || "Failed to update profile settings");
      }
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred while saving.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-medium text-sm">Loading platform configurations...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10 max-w-4xl text-left">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Platform Settings</h1>
          <p className="text-slate-500 mt-1">Manage your institution's profile, domains, and global preferences.</p>
        </div>

        <div className="grid gap-8">
          {/* Institutional Profile */}
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-5 bg-white flex items-center gap-4">
              <div className="p-3 bg-primary/10 text-primary rounded-xl">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Institutional Profile</h3>
                <p className="text-xs text-slate-500">Public-facing details for your OMR portal.</p>
              </div>
            </div>

            <div className="p-6 bg-slate-50/30">
              <form onSubmit={handleSubmit} className="space-y-6">
                {success && (
                  <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl animate-in fade-in">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="font-semibold text-sm">School profile updated successfully.</span>
                  </div>
                )}
                {error && (
                  <div className="flex items-center gap-3 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl animate-in fade-in">
                    <AlertCircle className="h-4 w-4" />
                    <span className="font-semibold text-sm">{error}</span>
                  </div>
                )}

                {/* Institution Logo */}
                <div className="mb-6 space-y-3">
                  <label className="block text-sm font-semibold text-slate-700">Institution Logo</label>
                  <div className="flex items-center gap-6">
                    <div className="h-20 w-20 rounded-2xl border-2 border-slate-100 bg-white overflow-hidden flex items-center justify-center p-2 shadow-sm shrink-0">
                      {logoUrl ? (
                        <img src={logoUrl} alt="School Logo" className="w-full h-full object-contain" />
                      ) : (
                        <Building2 className="h-8 w-8 text-slate-300" />
                      )}
                    </div>
                    
                    <div className="flex-1 space-y-2">
                      <div className="relative inline-block">
                        <input 
                          type="file" 
                          accept="image/png, image/jpeg" 
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed" 
                          onChange={handleLogoSelect}
                          disabled={saving}
                        />
                        <button 
                          type="button" 
                          className="inline-flex items-center justify-center border border-slate-200 px-4 py-2 text-sm font-bold bg-white text-slate-700 hover:bg-slate-50 rounded-lg shadow-sm transition-all pointer-events-none disabled:opacity-50" 
                          disabled={saving}
                        >
                          <UploadCloud className="h-4 w-4 mr-2 text-slate-500" />
                          {selectedLogoFile ? "Logo Selected" : "Choose New Logo"}
                        </button>
                      </div>
                      <p className="text-[11px] font-medium text-slate-400">Supported formats: PNG, JPG (Max 2MB). Ideal proportion: 1:1.</p>
                    </div>
                  </div>
                </div>

                {/* Name & Subdomain Inputs */}
                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label htmlFor="schoolName" className="block text-sm font-semibold text-slate-700">Official School Name</label>
                    <input 
                      id="schoolName" 
                      type="text"
                      value={schoolName} 
                      onChange={e => setSchoolName(e.target.value)}
                      required
                      minLength={3}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary focus:border-transparent rounded-xl shadow-sm transition-all text-sm font-medium" 
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label htmlFor="subdomain" className="block text-sm font-semibold text-slate-700">Portal Subdomain</label>
                    <div className="flex rounded-xl shadow-sm overflow-hidden">
                      <span className="flex items-center justify-center px-4 border border-r-0 border-slate-200 bg-slate-100 text-slate-500 font-medium text-sm">
                        https://
                      </span>
                      <input 
                        id="subdomain" 
                        disabled 
                        value={subdomain} 
                        className="flex-1 min-w-0 px-4 py-2.5 bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed text-sm font-medium focus:outline-none" 
                      />
                      <span className="flex items-center justify-center px-4 border border-l-0 border-slate-200 bg-slate-100 text-slate-500 font-medium text-sm">
                        -omr.localhost
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium mt-1">Subdomains cannot be changed once registered.</p>
                  </div>
                </div>

                {/* Contact & Address Details */}
                <div className="grid sm:grid-cols-3 gap-6 pt-4 border-t border-slate-100">
                  <div className="space-y-2 sm:col-span-2">
                    <label htmlFor="address" className="block text-sm font-semibold text-slate-700">School Address</label>
                    <input 
                      id="address" 
                      type="text"
                      value={address} 
                      onChange={e => setAddress(e.target.value)}
                      placeholder="e.g. 12 Greenfield Way, Lagos, Nigeria"
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary focus:border-transparent rounded-xl shadow-sm transition-all text-sm font-medium" 
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="contactPhone" className="block text-sm font-semibold text-slate-700">Contact Phone</label>
                    <input 
                      id="contactPhone" 
                      type="text"
                      value={contactPhone} 
                      onChange={e => setContactPhone(e.target.value)}
                      placeholder="e.g. +234 803 123 4567"
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary focus:border-transparent rounded-xl shadow-sm transition-all text-sm font-medium" 
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-3">
                    <label htmlFor="contactEmail" className="block text-sm font-semibold text-slate-700">Contact Email</label>
                    <input 
                      id="contactEmail" 
                      type="email"
                      value={contactEmail} 
                      onChange={e => setContactEmail(e.target.value)}
                      placeholder="e.g. contact@greenfield.edu.ng"
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary focus:border-transparent rounded-xl shadow-sm transition-all text-sm font-medium" 
                    />
                  </div>
                </div>

                {/* Theme Settings Swatches */}
                <div className="pt-6 border-t border-slate-200">
                  <div className="flex items-center gap-2 mb-4">
                    <Palette className="h-5 w-5 text-slate-400" />
                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest">Theme Settings</h3>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-6 bg-slate-50 border border-slate-100 rounded-2xl p-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-semibold text-slate-700">Primary Color</label>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Main Structure</span>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {PRIMARY_COLORS.map(c => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setThemePrimary(c.value)}
                            title={c.name}
                            className={`h-8 w-8 rounded-full border shadow-sm transition-all focus:outline-none ${themePrimary.toLowerCase() === c.value.toLowerCase() ? 'ring-2 ring-offset-2 ring-primary scale-110 border-transparent shadow-md' : 'border-black/10 hover:scale-105'}`}
                            style={{ backgroundColor: c.value }}
                          />
                        ))}
                        
                        {/* Custom Pipette Color Picker */}
                        <div className={`relative h-8 w-8 rounded-full border shadow-sm hover:scale-105 transition-all flex items-center justify-center cursor-pointer ${
                          !PRIMARY_COLORS.some(c => c.value.toLowerCase() === themePrimary.toLowerCase()) 
                            ? 'ring-2 ring-offset-2 ring-primary scale-110 border-transparent shadow-md' 
                            : 'border-black/10 bg-white'
                        }`}
                        style={{ backgroundColor: themePrimary }}>
                          <input
                            type="color"
                            value={themePrimary}
                            onChange={(e) => setThemePrimary(e.target.value)}
                            title="Choose Custom Color"
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          />
                          <Palette className="h-4 w-4 text-white mix-blend-difference pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-semibold text-slate-700">Secondary Color</label>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Highlights</span>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {SECONDARY_COLORS.map(c => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setThemeSecondary(c.value)}
                            title={c.name}
                            className={`h-8 w-8 rounded-full border shadow-sm transition-all focus:outline-none ${themeSecondary.toLowerCase() === c.value.toLowerCase() ? 'ring-2 ring-offset-2 ring-secondary scale-110 border-transparent shadow-md' : 'border-black/10 hover:scale-105'}`}
                            style={{ backgroundColor: c.value }}
                          />
                        ))}
                        
                        {/* Custom Pipette Color Picker */}
                        <div className={`relative h-8 w-8 rounded-full border shadow-sm hover:scale-105 transition-all flex items-center justify-center cursor-pointer ${
                          !SECONDARY_COLORS.some(c => c.value.toLowerCase() === themeSecondary.toLowerCase()) 
                            ? 'ring-2 ring-offset-2 ring-secondary scale-110 border-transparent shadow-md' 
                            : 'border-black/10 bg-white'
                        }`}
                        style={{ backgroundColor: themeSecondary }}>
                          <input
                            type="color"
                            value={themeSecondary}
                            onChange={(e) => setThemeSecondary(e.target.value)}
                            title="Choose Custom Color"
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          />
                          <Palette className="h-4 w-4 text-white mix-blend-difference pointer-events-none" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex justify-end">
                  <button 
                    type="submit" 
                    disabled={saving} 
                    className="inline-flex items-center justify-center bg-primary hover:bg-primary/95 text-white font-bold px-8 py-2.5 rounded-xl shadow-md transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {saving ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...</>
                    ) : (
                      "Save Profile Changes"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Security & Billing */}
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-5 bg-white flex items-center gap-4">
              <div className="p-3 bg-slate-100 text-slate-600 rounded-xl">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Security & Billing</h3>
                <p className="text-xs text-slate-500">Manage active subscription and admin accounts.</p>
              </div>
            </div>
            
            <div className="p-6 bg-slate-50/30">
              <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                <div>
                  <h4 className="font-bold text-slate-900">Current Plan</h4>
                  <p className="text-sm font-semibold text-emerald-600">Enterprise Edition (Active)</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
