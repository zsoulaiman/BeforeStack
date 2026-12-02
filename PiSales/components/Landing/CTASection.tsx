"use client";
import { motion } from "framer-motion";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export function CTASection() {
  const benefits = [
    "No credit card required",
    "14-day free trial",
    "Cancel anytime",
  ];

  return (
    <section className="py-40 relative overflow-hidden bg-[#0A0A0A] flex items-center justify-center">
      {/* Background Effects */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-orange-600/20 via-black to-black" />
      <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-30 mix-blend-overlay" />
      
      <motion.div
        className="absolute inset-0"
        animate={{
          background: [
            "radial-gradient(circle at 20% 50%, rgba(249, 115, 22, 0.1) 0%, transparent 50%)",
            "radial-gradient(circle at 80% 50%, rgba(249, 115, 22, 0.1) 0%, transparent 50%)",
            "radial-gradient(circle at 20% 50%, rgba(249, 115, 22, 0.1) 0%, transparent 50%)",
          ],
        }}
        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
      />

      <div className="max-w-5xl mx-auto px-4 text-center relative z-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.5, rotate: -10 }}
          whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, type: "spring", bounce: 0.4 }}
          className="mb-16 inline-block"
        >
          <div className="relative group cursor-default">
            <div className="absolute inset-0 bg-orange-500 blur-[4rem] opacity-40 group-hover:opacity-60 transition-opacity duration-500" />
            <div className="relative w-32 h-32 rounded-[2.5rem] bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center shadow-[0_0_50px_rgba(249,115,22,0.3)] rotate-3 group-hover:rotate-12 group-hover:scale-110 transition-all duration-500 border-4 border-white/10">
              <span className="text-6xl font-black text-white drop-shadow-xl">π</span>
            </div>
          </div>
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-6xl md:text-8xl lg:text-9xl font-black text-white mb-10 tracking-tighter leading-[0.9]"
        >
          Ready to <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-500">transform</span><br />
          your presales?
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
          className="text-2xl md:text-3xl text-slate-400 mb-16 max-w-3xl mx-auto leading-relaxed font-light"
        >
          Join thousands of solution architects designing better clouds faster. 
          Stop wrestling with diagrams and start winning deals.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 }}
          className="flex flex-col md:flex-row items-center justify-center gap-8"
        >
          <Link
            href="/signup"
            className="group relative px-12 py-6 bg-orange-600 hover:bg-orange-500 text-white text-2xl font-bold rounded-2xl transition-all hover:scale-105 shadow-[0_0_40px_rgba(249,115,22,0.3)] hover:shadow-[0_0_60px_rgba(249,115,22,0.5)] overflow-hidden"
          >
            <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
            <span className="relative flex items-center gap-4">
              Start Free Trial <ArrowRight className="w-7 h-7 group-hover:translate-x-1 transition-transform" />
            </span>
          </Link>
          <Link
            href="/demo"
            className="px-12 py-6 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white text-2xl font-bold rounded-2xl transition-all backdrop-blur-sm"
          >
            Book Demo
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.4 }}
          className="flex flex-wrap items-center justify-center gap-8 mt-12"
        >
          {benefits.map((benefit, index) => (
            <div key={index} className="flex items-center gap-2 text-slate-400">
              <CheckCircle2 className="w-5 h-5 text-orange-500" />
              <span className="font-medium">{benefit}</span>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

export function MiniStats() {
  const stats = [
    { value: "10k+", label: "Architects" },
    { value: "$500M+", label: "Cloud Spend Managed" },
    { value: "4.9/5", label: "User Rating" },
    { value: "99.9%", label: "Uptime SLA" },
  ];

  return (
    <div className="py-24 border-t border-white/10 bg-[#050505]">
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-12 lg:gap-20">
          {stats.map((stat, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="text-center group cursor-default"
            >
              <div className="text-5xl md:text-6xl font-black text-white mb-4 group-hover:text-orange-500 transition-colors duration-500 tracking-tighter">
                {stat.value}
              </div>
              <div className="text-sm md:text-base text-slate-500 uppercase tracking-[0.2em] font-bold group-hover:text-white transition-colors">
                {stat.label}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
