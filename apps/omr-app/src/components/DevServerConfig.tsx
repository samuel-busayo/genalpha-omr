import { useState } from "react";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { CheckCircle2, Loader2, RotateCcw, Server, Wifi } from "lucide-react";
import {
    RECOMMENDED_LAN_IP,
    clearServerOverrides,
    getApiBaseUrl,
    getPortalBaseUrl,
    getServerOverrides,
    normalizeServerOrigin,
    saveServerOverrides,
} from "../lib/config";

interface DevServerConfigProps {
    onServerChanged?: (portalUrl: string) => void;
    compact?: boolean;
}

export function DevServerConfig({ onServerChanged, compact = false }: DevServerConfigProps) {
    const initialOverrides = getServerOverrides();
    const [portalInput, setPortalInput] = useState(
        initialOverrides.portalUrl || getPortalBaseUrl()
    );
    const [apiInput, setApiInput] = useState(initialOverrides.apiUrl || "");
    const [statusMsg, setStatusMsg] = useState<{
        text: string;
        tone: "ok" | "err" | "info";
    } | null>(null);
    const [testing, setTesting] = useState(false);

    const applyOrigin = (nextPortal: string, nextApi = "") => {
        const normalizedPortal = normalizeServerOrigin(nextPortal, 3000);
        const normalizedApi = nextApi.trim()
            ? normalizeServerOrigin(nextApi, 3001)
            : "";

        if (!normalizedPortal) {
            setStatusMsg({ text: "Enter a valid host IP or URL (e.g. 192.168.1.108:3000).", tone: "err" });
            return;
        }

        saveServerOverrides({
            portalUrl: normalizedPortal,
            apiUrl: normalizedApi || undefined,
        });
        setPortalInput(normalizedPortal);
        setApiInput(normalizedApi);
        setStatusMsg({
            text: `Active portal set to ${normalizedPortal}`,
            tone: "ok",
        });
        onServerChanged?.(normalizedPortal);
    };

    const handleReset = () => {
        clearServerOverrides();
        const def = getPortalBaseUrl();
        setPortalInput(def);
        setApiInput("");
        setStatusMsg({ text: `Reset to build default (${def})`, tone: "info" });
        onServerChanged?.(def);
    };

    const handleTestConnection = async () => {
        const targetPortal = normalizeServerOrigin(portalInput || getPortalBaseUrl(), 3000);
        if (!targetPortal) {
            setStatusMsg({ text: "Enter a valid portal host first.", tone: "err" });
            return;
        }

        setTesting(true);
        setStatusMsg({ text: `Testing ${targetPortal}/api/omr/version...`, tone: "info" });

        try {
            const url = `${targetPortal}/api/omr/version`;
            const res = await tauriFetch(url, {
                method: "GET",
                connectTimeout: 8000,
            } as any).catch(() => fetch(url));

            if (!res.ok) {
                setStatusMsg({
                    text: `Reachable but returned HTTP ${res.status}. Verify Next.js portal routes.`,
                    tone: "err",
                });
            } else {
                const data = await res.json().catch(() => ({}));
                saveServerOverrides({
                    portalUrl: targetPortal,
                    apiUrl: apiInput.trim() ? normalizeServerOrigin(apiInput, 3001) : undefined,
                });
                onServerChanged?.(targetPortal);
                setStatusMsg({
                    text: `Connected! ${data.appName || "Portal"} v${data.version || "0.0.3"}`,
                    tone: "ok",
                });
            }
        } catch (err: any) {
            setStatusMsg({
                text: `Cannot reach ${targetPortal} (${err?.message || "network timeout"}). Ensure phone & PC share Wi-Fi/hotspot and firewall allows port 3000.`,
                tone: "err",
            });
        } finally {
            setTesting(false);
        }
    };

    return (
        <div
            className={`rounded-2xl border border-slate-200 bg-slate-50/90 text-left ${
                compact ? "p-3 space-y-2.5" : "p-4 space-y-3"
            }`}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-700">
                    <Server className="h-3.5 w-3.5 text-primary" />
                    Dev Server / Localhost IP
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-500 truncate max-w-[170px]">
                    {getApiBaseUrl().replace(/^https?:\/\//, "")}
                </span>
            </div>

            <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Portal Host URL or LAN IP
                </label>
                <div className="flex gap-1.5">
                    <input
                        type="text"
                        value={portalInput}
                        onChange={(e) => setPortalInput(e.target.value)}
                        placeholder={`http://${RECOMMENDED_LAN_IP}:3000`}
                        className="flex-1 h-9 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-mono font-semibold text-slate-900"
                    />
                    <button
                        type="button"
                        onClick={() => applyOrigin(portalInput, apiInput)}
                        className="h-9 px-3 rounded-xl bg-primary text-white text-[11px] font-black shrink-0"
                    >
                        Apply
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
                <button
                    type="button"
                    onClick={() => applyOrigin(`http://${RECOMMENDED_LAN_IP}:3000`)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-primary text-[10px] font-mono font-bold text-slate-700"
                >
                    Wi-Fi {RECOMMENDED_LAN_IP}:3000
                </button>
                <button
                    type="button"
                    onClick={() => applyOrigin("http://10.0.2.2:3000")}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-primary text-[10px] font-mono font-bold text-slate-700"
                >
                    Emulator 10.0.2.2:3000
                </button>
                <button
                    type="button"
                    onClick={() => applyOrigin("http://localhost:3000")}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-primary text-[10px] font-mono font-bold text-slate-700"
                >
                    USB adb localhost:3000
                </button>
            </div>

            <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Optional Companion API URL (leave blank to use Portal directly)
                </label>
                <input
                    type="text"
                    value={apiInput}
                    onChange={(e) => setApiInput(e.target.value)}
                    placeholder={`Same as Portal (or e.g. http://${RECOMMENDED_LAN_IP}:3001)`}
                    className="w-full h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-mono text-slate-700"
                />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestConnection}
                    className="h-8 px-3 rounded-xl bg-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                    {testing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                        <Wifi className="h-3 w-3" />
                    )}
                    Test Connection
                </button>

                <button
                    type="button"
                    onClick={handleReset}
                    className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-[10px] font-bold inline-flex items-center gap-1"
                >
                    <RotateCcw className="h-3 w-3" /> Default
                </button>
            </div>

            {statusMsg && (
                <div
                    className={`rounded-xl px-2.5 py-2 text-[11px] font-semibold flex items-start gap-1.5 ${
                        statusMsg.tone === "ok"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : statusMsg.tone === "err"
                            ? "bg-rose-50 text-rose-800 border border-rose-200"
                            : "bg-blue-50 text-blue-800 border border-blue-200"
                    }`}
                >
                    {statusMsg.tone === "ok" && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600" />
                    )}
                    <span>{statusMsg.text}</span>
                </div>
            )}
        </div>
    );
}

