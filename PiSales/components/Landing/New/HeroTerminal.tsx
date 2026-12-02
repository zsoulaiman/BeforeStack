"use client";

import React, { useEffect, useState } from "react";
import { Terminal } from "./Terminal";
import { Check, Database, Globe, Lock, Server } from "lucide-react";
import { motion } from "framer-motion";

export const HeroTerminal = () => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev < 4 ? prev + 1 : 0));
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Terminal className="bg-[#0f0f0f] border-slate-800 shadow-2xl shadow-orange-500/10">
      <div className="space-y-4 font-mono text-sm">
        <div className="flex items-center gap-2 text-slate-400">
          <span className="text-green-500">➜</span>
          <span>diana design --input "High-scale e-commerce on AWS"</span>
        </div>

        {step >= 0 && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-slate-300"
          >
            <span className="text-blue-400">ℹ</span> Analyzing requirements...
          </motion.div>
        )}

        {step >= 1 && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-2 pl-4 border-l-2 border-slate-800"
          >
            <div className="flex items-center gap-2 text-slate-300">
              <Globe className="w-4 h-4 text-purple-400" />
              <span>Global CDN (CloudFront) identified</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Server className="w-4 h-4 text-orange-400" />
              <span>Auto-scaling EKS Cluster required</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Database className="w-4 h-4 text-blue-400" />
              <span>Multi-region Aurora PostgreSQL</span>
            </div>
          </motion.div>
        )}

        {step >= 2 && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-slate-300"
          >
            <span className="text-blue-400">ℹ</span> Validating security compliance (SOC2)...
          </motion.div>
        )}

        {step >= 3 && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-2 pl-4 border-l-2 border-slate-800"
          >
            <div className="flex items-center gap-2 text-green-400">
              <Lock className="w-4 h-4" />
              <span>WAF rules configured</span>
            </div>
            <div className="flex items-center gap-2 text-green-400">
              <Check className="w-4 h-4" />
              <span>IAM least-privilege policies generated</span>
            </div>
          </motion.div>
        )}

        {step >= 4 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 p-3 bg-green-500/10 border border-green-500/20 rounded text-green-400 flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Architecture generated successfully (2.4s)</span>
          </motion.div>
        )}
      </div>
    </Terminal>
  );
};
