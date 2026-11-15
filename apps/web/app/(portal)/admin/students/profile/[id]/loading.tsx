export default function StudentProfileLoading() {
    return (
        <div className="w-full space-y-6 animate-pulse pb-20 max-w-6xl mx-auto select-none">
            {/* Header skeleton */}
            <div className="h-28 rounded-3xl bg-slate-100 border-2 border-slate-200 p-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-slate-200" />
                    <div className="space-y-2">
                        <div className="h-6 w-52 bg-slate-200 rounded" />
                        <div className="h-4 w-72 bg-slate-100 rounded" />
                    </div>
                </div>
            </div>

            {/* Profile layout skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left quick info card skeleton */}
                <div className="lg:col-span-4 space-y-6">
                    <div className="h-96 rounded-3xl bg-slate-900/90 border border-slate-800" />
                    <div className="h-40 rounded-3xl bg-white border border-slate-200" />
                </div>

                {/* Right form sections skeleton */}
                <div className="lg:col-span-8 space-y-6">
                    <div className="h-64 rounded-3xl bg-white border border-slate-200" />
                    <div className="h-80 rounded-3xl bg-white border border-slate-200" />
                    <div className="h-64 rounded-3xl bg-white border border-slate-200" />
                </div>
            </div>
        </div>
    );
}
