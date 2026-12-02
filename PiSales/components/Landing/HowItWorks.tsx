"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

const steps = [
  {
    number: "01",
    title: "Connect Platform",
    description: "Link your GCP account and configure your pricing preferences in just a few clicks.",
  },
  {
    number: "02",
    title: "Describe Needs",
    description: "Tell Diana your client's needs in plain English. No technical jargon required.",
  },
  {
    number: "03",
    title: "AI Design",
    description: "Our AI analyzes requirements and generates optimal cloud architecture with best practices.",
  },
  {
    number: "04",
    title: "Cost Calculation",
    description: "Get accurate pricing instantly with live GCP pricing data and commitment discounts.",
  },
  {
    number: "05",
    title: "Generate Proposal",
    description: "Export professional proposals with diagrams, specs, and pricing in one click.",
  },
];

export function HowItWorks() {
  const [activeStep, setActiveStep] = useState(2);

  return (
    <section className="py-40 bg-black relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-black via-orange-950/10 to-black" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid lg:grid-cols-2 gap-20 items-center">
          <div>
            <motion.span
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-orange-500 font-bold text-lg uppercase tracking-widest mb-4 block"
            >
              How it works
            </motion.span>
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="text-5xl md:text-7xl font-black text-white mb-8 leading-tight tracking-tight"
            >
              From prompt to <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 via-orange-400 to-amber-500">
                proposal.
              </span>
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="text-slate-400 text-xl mb-16 max-w-lg leading-relaxed"
            >
              PiSales quietly powers your presales workflow, designing architectures with 100% accuracy and pushing accurate pricing to your proposals.
            </motion.p>

            <div className="space-y-6">
              {steps.map((step, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 * index }}
                  className={`group relative pl-8 py-6 cursor-pointer transition-all duration-500 border-l-4 ${
                    activeStep === index
                      ? "border-orange-500 bg-gradient-to-r from-orange-500/10 to-transparent"
                      : "border-white/10 hover:border-white/30"
                  }`}
                  onClick={() => setActiveStep(index)}
                >
                  <div className="flex items-start gap-6">
                    <span className={`text-2xl font-black tracking-tighter ${
                      activeStep === index ? "text-orange-500" : "text-slate-600"
                    }`}>
                      {step.number}
                    </span>
                    <div>
                      <h4 className={`text-xl font-bold mb-2 transition-colors ${
                        activeStep === index ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                      }`}>
                        {step.title}
                      </h4>
                      <motion.div
                        initial={false}
                        animate={{ 
                          height: activeStep === index ? "auto" : 0,
                          opacity: activeStep === index ? 1 : 0
                        }}
                        transition={{ duration: 0.3 }}
                        className="overflow-hidden"
                      >
                        <p className="text-slate-400 text-base leading-relaxed">
                          {step.description}
                        </p>
                      </motion.div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="relative lg:h-[800px] flex items-center"
          >
            <div className="absolute -inset-10 bg-orange-500/20 rounded-[3rem] blur-3xl opacity-30" />
            <div className="relative w-full bg-[#0a0a0a] rounded-[2rem] border border-white/10 p-8 shadow-2xl overflow-hidden">
              {/* Browser Header */}
              <div className="flex items-center gap-3 mb-8 pb-6 border-b border-white/5">
                <div className="flex gap-2">
                  <div className="w-3.5 h-3.5 rounded-full bg-red-500/20 border border-red-500/50" />
                  <div className="w-3.5 h-3.5 rounded-full bg-yellow-500/20 border border-yellow-500/50" />
                  <div className="w-3.5 h-3.5 rounded-full bg-green-500/20 border border-green-500/50" />
                </div>
                <div className="px-4 py-1.5 rounded-full bg-white/5 border border-white/5 text-xs text-slate-500 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-orange-500" />
                  pisales.io/architect
                </div>
              </div>

              {/* Dashboard Content */}
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="text-sm text-slate-500">Project</div>
                    <div className="text-xl font-bold text-white">E-commerce Migration</div>
                  </div>
                  <div className="px-4 py-2 bg-orange-500/10 text-orange-400 rounded-lg text-sm font-medium border border-orange-500/20">
                    In Progress
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: "Est. Cost", value: "$4,250/mo", color: "text-white" },
                    { label: "Accuracy", value: "98.5%", color: "text-green-400" },
                    { label: "Services", value: "12", color: "text-white" },
                  ].map((stat, i) => (
                    <div key={i} className="p-4 rounded-xl bg-white/5 border border-white/5">
                      <div className="text-xs text-slate-500 mb-1">{stat.label}</div>
                      <div className={`text-lg font-bold ${stat.color}`}>{stat.value}</div>
                    </div>
                  ))}
                </div>
                
                <div className="space-y-4 pt-4">
                   <div className="flex items-center justify-between text-sm text-slate-400">
                    <span>Architecture Analysis</span>
                    <span>Live Stream</span>
                   </div>
                   
                   <div className="space-y-3">
                    {[
                      { day: 1, g: 356, m: 167, match: "47%" },
                      { day: 2, g: 340, m: 180, match: "53%" },
                      { day: 3, g: 236, m: 146, match: "62%" },
                      { day: 4, g: 355, m: 355, match: "100%" },
                      { day: 5, g: 367, m: 364, match: "99%" },
                      { day: 6, g: 334, m: 334, match: "100%" },
                    ].map((row, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.5 + i * 0.1 }}
                        className="flex items-center justify-between p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-xs font-bold text-slate-500">
                            D{row.day}
                          </div>
                          <div>
                            <div className="text-sm font-medium text-slate-300">Analysis Run #{row.day}0{i}</div>
                            <div className="text-xs text-slate-600">Completed in 2.4s</div>
                          </div>
                        </div>
                        <div className={`text-sm font-bold ${
                          Number.parseInt(row.match) >= 95 ? "text-green-400" :
                          Number.parseInt(row.match) >= 60 ? "text-orange-400" : "text-slate-400"
                        }`}>
                          {row.match}
                        </div>
                      </motion.div>
                    ))}
                  </div>
               </div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.2 }}
                  className="mt-6 p-6 bg-gradient-to-r from-orange-500/20 to-orange-600/10 rounded-xl border border-orange-500/20 flex items-center justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-3 h-3 rounded-full bg-orange-500 animate-pulse shadow-[0_0_10px_rgba(249,115,22,0.5)]" />
                    <div>
                       <div className="text-orange-400 text-sm font-bold">Optimization Complete</div>
                       <div className="text-orange-500/60 text-xs">Ready for export</div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-orange-500" />
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
