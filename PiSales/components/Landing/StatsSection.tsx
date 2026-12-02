"use client";
import { motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";

interface StatItemProps {
  value: string;
  label: string;
  delay?: number;
}


export function StatItem({ value, label, delay = 0 }: StatItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.8, delay, type: "spring", bounce: 0.4 }}
      className="text-center p-10 relative group"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-orange-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-3xl" />
      <div className="relative z-10">
        <div className="text-7xl md:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-500 mb-4 tracking-tighter">
          {value}
        </div>
        <div className="text-xl md:text-2xl text-orange-500 font-bold uppercase tracking-widest">{label}</div>
      </div>
    </motion.div>
  );
}

export function StatsSection() {
  const stats = [
    { value: "10x", label: "Faster Proposals" },
    { value: "85%", label: "Win Rate Increase" },
    { value: "$2M+", label: "Avg Deal Size" },
    { value: "50+", label: "GCP Services" },
  ];

  return (
    <section className="py-32 border-y border-white/10 bg-black relative overflow-hidden">
      <motion.div
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-orange-900/20 via-black to-black opacity-50"
        animate={{
          opacity: [0.3, 0.5, 0.3],
        }}
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid md:grid-cols-4 gap-12 divide-x divide-white/5">
          {stats.map((stat, index) => (
            <StatItem
              key={index}
              value={stat.value}
              label={stat.label}
              delay={index * 0.1}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function TrustBadges() {
  const badges = [
    { text: "SOC2 Type II" },
    { text: "GCP Verified" },
    { text: "ISO 27001" },
    { text: "GDPR Compliant" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1 }}
      className="flex flex-wrap items-center justify-center gap-4 md:gap-8 text-base text-slate-500 py-8"
    >
      {badges.map((badge, index) => (
        <motion.div
          key={index}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 1.2 + index * 0.1 }}
          whileHover={{ scale: 1.05, color: "#f97316" }}
          className="flex items-center gap-2 px-4 py-2 rounded-full border border-white/5 bg-white/5 hover:bg-orange-500/10 hover:border-orange-500/20 transition-all cursor-default"
        >
          <CheckCircle2 className="w-5 h-5 text-green-500" />
          <span className="font-medium">{badge.text}</span>
        </motion.div>
      ))}
    </motion.div>
  );
}
