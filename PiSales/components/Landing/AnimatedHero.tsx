"use client";
import { motion } from "framer-motion";
import { Cloud, Database, Shield, Cpu, BarChart3, Network, Zap, Lock } from "lucide-react";

const floatingIcons = [
  { Icon: Cloud, color: "bg-orange-600", x: "10%", y: "20%", delay: 0 },
  { Icon: Database, color: "bg-orange-500", x: "85%", y: "15%", delay: 0.5 },
  { Icon: Shield, color: "bg-amber-600", x: "75%", y: "65%", delay: 1 },
  { Icon: Cpu, color: "bg-red-600", x: "20%", y: "75%", delay: 1.5 },
  { Icon: BarChart3, color: "bg-orange-400", x: "90%", y: "45%", delay: 2 },
  { Icon: Network, color: "bg-amber-500", x: "5%", y: "50%", delay: 2.5 },
  { Icon: Zap, color: "bg-yellow-500", x: "65%", y: "85%", delay: 3 },
  { Icon: Lock, color: "bg-red-500", x: "35%", y: "10%", delay: 3.5 },
];

export function FloatingIcons() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {floatingIcons.map(({ Icon, color, x, y, delay }, index) => (
        <motion.div
          key={index}
          className={`absolute w-16 h-16 ${color} rounded-2xl flex items-center justify-center shadow-2xl shadow-orange-500/20 border border-white/10`}
          style={{ left: x, top: y }}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ 
            opacity: 1, 
            scale: 1,
            y: [0, -20, 0],
            rotate: [0, 5, -5, 0],
          }}
          transition={{
            opacity: { duration: 0.5, delay },
            scale: { duration: 0.5, delay },
            y: { duration: 4, repeat: Infinity, ease: "easeInOut", delay: delay + 0.5 },
            rotate: { duration: 6, repeat: Infinity, ease: "easeInOut", delay: delay + 0.5 },
          }}
        >
          <Icon className="w-8 h-8 text-white" />
        </motion.div>
      ))}
    </div>
  );
}

export function OrbitingRings() {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      {[500, 700, 900].map((size, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full border border-orange-500/20"
          style={{ width: size, height: size }}
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ 
            opacity: [0.1, 0.3, 0.1],
            rotate: i % 2 === 0 ? 360 : -360,
            scale: [1, 1.05, 1],
          }}
          transition={{
            opacity: { duration: 3, repeat: Infinity, ease: "easeInOut", delay: i * 0.5 },
            rotate: { duration: 30 + i * 15, repeat: Infinity, ease: "linear" },
            scale: { duration: 5, repeat: Infinity, ease: "easeInOut", delay: i * 1 },
          }}
        />
      ))}
    </div>
  );
}

export function GlowingOrb() {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      <motion.div
        className="w-48 h-48 rounded-full bg-gradient-to-br from-orange-500 to-red-600 shadow-[0_0_100px_rgba(249,115,22,0.4)]"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 1, delay: 0.2, type: "spring" }}
      >
        <motion.div
          className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-400 to-red-500"
          animate={{ 
            boxShadow: [
              "0 0 60px 20px rgba(249, 115, 22, 0.3)",
              "0 0 100px 40px rgba(249, 115, 22, 0.5)",
              "0 0 60px 20px rgba(249, 115, 22, 0.3)",
            ],
          }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-6xl font-bold text-white drop-shadow-lg">π</span>
        </div>
      </motion.div>
    </div>
  );
}

export function ParticleField() {
  const particles = Array.from({ length: 60 }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    y: Math.random() * 100,
    size: Math.random() * 4 + 1,
    duration: Math.random() * 3 + 2,
    delay: Math.random() * 2,
    color: Math.random() > 0.5 ? "bg-orange-500" : "bg-white",
  }));

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {particles.map((particle) => (
        <motion.div
          key={particle.id}
          className={`absolute rounded-full ${particle.color}`}
          style={{
            left: `${particle.x}%`,
            top: `${particle.y}%`,
            width: particle.size,
            height: particle.size,
          }}
          animate={{
            opacity: [0, 0.4, 0],
            scale: [0, 1, 0],
            y: [0, -20, 0],
          }}
          transition={{
            duration: particle.duration,
            repeat: Infinity,
            delay: particle.delay,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

export function GridBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div 
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(249, 115, 22, 0.3) 1px, transparent 1px),
            linear-gradient(90deg, rgba(249, 115, 22, 0.3) 1px, transparent 1px)
          `,
          backgroundSize: '60px 60px',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/80 to-black" />
    </div>
  );
}

export function AnimatedGradient() {
  return (
    <>
      <motion.div
        className="absolute inset-0 pointer-events-none mix-blend-screen"
        style={{
          background: "radial-gradient(circle at 50% 30%, rgba(249, 115, 22, 0.25) 0%, transparent 60%)",
        }}
        animate={{
          opacity: [0.6, 0.9, 0.6],
          scale: [1, 1.1, 1],
        }}
        transition={{
          duration: 6,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      <motion.div
        className="absolute inset-0 pointer-events-none mix-blend-overlay"
        style={{
          background: "radial-gradient(circle at 80% 20%, rgba(220, 38, 38, 0.2) 0%, transparent 50%)",
        }}
        animate={{
          opacity: [0.3, 0.6, 0.3],
        }}
        transition={{
          duration: 8,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 2,
        }}
      />
    </>
  );
}
