
export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full bg-[#002147] text-white pt-16 pb-8 overflow-hidden relative">
      {/* Decorative background element */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-[#FFD700]/5 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
      
      <div className="max-w-[1600px] mx-auto px-6 md:px-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          {/* Brand Info */}
          <div className="space-y-6 col-span-1 lg:col-span-1">
            <div className="w-[180px]">
              <div className="inline-block -ml-4">
                <img 
                  src="/images/GenAlpha_OMR_Logo.png" 
                  alt="GenAlpha OMR Logo" 
                  className="h-16 md:h-20 w-auto object-contain mix-blend-screen grayscale contrast-200 invert scale-[1.5] origin-left"
                />
              </div>
              <p className="text-white/60 text-sm leading-relaxed text-left mt-4">
                Powering the next generation of smart schools across Africa with intelligent digital ecosystems and hands-on tech education.
              </p>
            </div>
          </div>

          {/* Right Section: Solutions, Company, Contact */}
          <div className="lg:col-span-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {/* Solutions */}
              <div>
                <h4 className="font-display text-base text-[#FFD700] mb-4 font-black uppercase tracking-wider">Solutions</h4>
                <ul className="space-y-3">
                  <li><a href="https://genalphaedtech.com/products#schmgtportal" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">School Suite</a></li>
                  <li><a href="#" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">OMR Platform</a></li>
                  <li><a href="https://genalphaedtech.com/products#attendance" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">Attendance App</a></li>
                  <li><a href="https://genalphaedtech.com/#stem-labs" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">STEM & Robotics</a></li>
                </ul>
              </div>

              {/* Company */}
              <div>
                <h4 className="font-display text-base text-[#FFD700] mb-4 font-black uppercase tracking-wider">Company</h4>
                <ul className="space-y-3">
                  <li><a href="https://genalphaedtech.com/about" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">About Us</a></li>
                  <li><a href="https://genalphaedtech.com/contact" className="text-white/60 hover:text-[#FFD700] transition-colors text-sm">Contact</a></li>
                </ul>
              </div>

              {/* Contact */}
              <div className="space-y-6">
                <h4 className="font-display text-base text-[#FFD700] mb-4 font-black uppercase tracking-wider">Get in Touch</h4>
                <div className="space-y-3">
                  <div className="flex items-center gap-4 group">
                    <span className="material-symbols-outlined text-[#FFD700] text-base group-hover:scale-110 transition-transform">mail</span>
                    <a href="mailto:genalphaedtechltd@gmail.com" className="text-white/60 hover:text-white transition-colors text-sm">genalphaedtechltd@gmail.com</a>
                  </div>
                  <div className="flex items-start gap-4 group">
                    <span className="material-symbols-outlined text-[#FFD700] text-base group-hover:scale-110 transition-transform mt-0.5">call</span>
                    <div className="flex flex-col gap-1">
                      <a href="tel:08096048157" className="text-white/60 hover:text-white transition-colors text-sm">08096048157</a>
                      <a href="tel:09164395209" className="text-white/60 hover:text-white transition-colors text-sm">09164395209</a>
                      <a href="tel:07026650537" className="text-white/60 hover:text-white transition-colors text-sm">07026650537</a>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 group">
                    <span className="material-symbols-outlined text-[#FFD700] text-base group-hover:scale-110 transition-transform">location_on</span>
                    <span className="text-white/60 text-sm">Nigeria</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="space-y-2 text-center md:text-left">
            <p className="text-[#FFD700]/40 text-[10px] font-bold tracking-widest uppercase">
              © {currentYear} GenAlpha EdTech Solution Ltd — RC 9535089
            </p>
            <p className="text-[#FFD700]/20 text-[9px] font-bold tracking-widest uppercase">
              A Private Company Limited by Shares registered in Nigeria.
            </p>
          </div>
          <div className="flex gap-3">
            {/* Social icons skipped for brevity, but mimicking layout */}
          </div>
        </div>
      </div>
    </footer>
  );
}
