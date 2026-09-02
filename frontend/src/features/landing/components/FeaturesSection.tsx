export function FeaturesSection() {
  const features = [
    {
      icon: "print",
      title: "QR-Enabled Answer Sheets",
      desc: "Automatically generate uniquely identifiable OMR sheets for every student and subject. Print them locally on standard A4 paper.",
    },
    {
      icon: "wifi_off",
      title: "100% Offline Mobile Scanning",
      desc: "Our native Android and iOS apps allow teachers to scan and grade OMR sheets instantly in the classroom, with absolutely zero internet required.",
    },
    {
      icon: "cloud_sync",
      title: "Seamless Cloud Sync",
      desc: "Once back online, the mobile app automatically pushes all locally processed scores to your school's private cloud portal securely.",
    },
    {
      icon: "query_stats",
      title: "Instant Results & Analytics",
      desc: "Eliminate manual grading errors. Generate detailed score reports, student analytics, and export directly to CSV or PDF.",
    },
  ];

  return (
    <section id="features" className="py-24 relative bg-white">
      <div className="max-w-[1600px] mx-auto px-6 md:px-12">
        <div className="text-center mb-16 max-w-3xl mx-auto">
          <h2 className="font-display font-black text-3xl md:text-5xl text-[#002147] leading-tight mb-6 tracking-tight">
            Built for Real-World School Infrastructure
          </h2>
          <div className="w-24 h-1.5 bg-[#FFD700] mx-auto rounded-full" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, i) => (
            <div
              key={i}
              className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm hover:shadow-2xl hover:scale-[1.02] transition-all duration-500 group relative overflow-hidden flex flex-col"
            >
              <div className="w-16 h-16 rounded-2xl bg-[#F9FAFB] border border-gray-100 flex items-center justify-center mb-6 group-hover:bg-[#FFD700]/10 group-hover:border-[#FFD700]/30 transition-colors">
                <span className="material-symbols-outlined text-3xl text-[#002147]">
                  {feature.icon}
                </span>
              </div>
              <h3 className="font-display font-black text-xl text-[#002147] leading-tight mb-4">
                {feature.title}
              </h3>
              <p className="text-gray-600 font-medium leading-relaxed flex-1">
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
