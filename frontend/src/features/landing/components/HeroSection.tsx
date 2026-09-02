import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

const ROTATING_PHRASES = [
  "Manage Examinations Offline",
  "Grade OMR Sheets Instantly",
  "Generate QR-Enabled Sheets",
  "Sync Securely to the Cloud"
];

export function HeroSection() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
    }, 3000); // 3 seconds duration as requested
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="relative w-full h-[85vh] min-h-[600px] flex items-center justify-center overflow-hidden">
      {/* Background Image Layer */}
      <div className="absolute inset-0 z-0">
        <img
          src="/images/genalpha_herosection.webp"
          alt="GenAlpha Hero"
          className="w-full h-full object-cover object-top opacity-90"
        />
        {/* Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#002147]/95 via-[#002147]/60 to-transparent z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#002147]/40 via-transparent to-transparent z-10" />
      </div>

      {/* Content Layer */}
      <div className="relative z-20 max-w-[1600px] mx-auto px-6 md:px-12 text-center">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="space-y-8 md:space-y-12 -mt-10 md:-mt-20"
        >
          {/* Dynamic Creative Headline */}
          <div className="space-y-6">
            <h1 
              className="font-display text-2xl sm:text-4xl md:text-[3.2rem] text-white leading-[1.1] tracking-tight font-black"
              style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.6), 0 0 40px rgba(0, 33, 71, 0.4)' }}
            >
              <span className="block mb-1">A Powerful Engine to</span>
              <div className="h-[2em] md:h-[1.2em] relative flex justify-center items-center">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={ROTATING_PHRASES[index]}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -20, opacity: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="absolute text-[#FFD700] px-4 md:px-0 text-lg sm:text-3xl md:text-[3.2rem] leading-tight font-black"
                    style={{ 
                      textShadow: '0 4px 20px rgba(0, 0, 0, 0.6), 0 0 30px rgba(255, 215, 0, 0.3)',
                    }}
                  >
                    {ROTATING_PHRASES[index]}
                  </motion.span>
                </AnimatePresence>
              </div>
            </h1>
            
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
              className="text-base md:text-xl text-white/90 max-w-4xl mx-auto drop-shadow-md leading-relaxed font-medium px-4 md:px-0"
            >
              We deliver an offline-first mobile OMR grading solution, saving schools from internet dependence while providing robust analytics and secure cloud syncing.
            </motion.p>
          </div>

          {/* CTA Buttons */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.8 }}
            className="flex flex-col sm:flex-row gap-4 md:gap-6 justify-center items-center px-4 md:px-0"
          >
            <Link to="/register" className="w-full sm:w-auto">
              <button className="w-full px-6 md:px-10 py-3.5 md:py-4 bg-[#FFD700] text-[#002147] font-display text-base md:text-xl rounded-2xl transition-all hover:scale-105 shadow-2xl hover:shadow-[#FFD700]/30 border-2 border-[#FFD700]/50 font-black uppercase tracking-widest">
                Register School
              </button>
            </Link>
            <a href="#features" className="w-full sm:w-auto">
              <button className="w-full px-6 md:px-10 py-3.5 md:py-4 bg-white/5 backdrop-blur-xl border-2 border-white/20 text-white font-display text-base md:text-xl rounded-2xl transition-all hover:bg-white/15 hover:scale-105 font-black uppercase tracking-widest">
                Explore Features
              </button>
            </a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
