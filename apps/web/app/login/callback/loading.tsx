export default function LoginCallbackLoading() {
    return (
        <div className="fixed inset-0 bg-white flex flex-col items-center justify-center gap-4 z-50">
            <div className="relative">
                <div className="h-12 w-12 rounded-full border-4 border-slate-100 border-t-primary animate-spin" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
                Signing you in...
            </p>
        </div>
    );
}
