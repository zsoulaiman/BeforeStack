"use client";
import { motion } from "framer-motion";
import { Brain, BarChart3, Shield, Code2, Zap, FileText, ArrowRight } from "lucide-react";
import { ReactNode } from "react";

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  delay?: number;
  className?: string;
}

export function FeatureCard({ icon, title, description, delay = 0, className = "" }: FeatureCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ y: -10, transition: { duration: 0.2 } }}
      className={`group relative p-10 rounded-[2.5rem] bg-[#0A0A0A] border border-white/5 hover:border-orange-500/30 transition-all duration-500 ${className}`}
    >
      <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-br from-orange-500/5 via-orange-500/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      {/* Glow Effect */}
      <div className="absolute -inset-px rounded-[2.5rem] bg-gradient-to-br from-orange-500/20 to-transparent opacity-0 group-hover:opacity-100 blur-lg transition-opacity duration-500" />
      
      <div className="relative z-10">
        <div className="w-20 h-20 rounded-3xl bg-white/5 border border-white/5 flex items-center justify-center mb-8 group-hover:bg-orange-500/10 group-hover:border-orange-500/20 group-hover:scale-110 transition-all duration-500 shadow-2xl">
          <div className="text-slate-400 group-hover:text-orange-500 transition-colors duration-500">
            {icon}
          </div>
        </div>
        
        <h3 className="text-3xl font-bold text-white mb-4 tracking-tight group-hover:text-orange-100 transition-colors">{title}</h3>
        <p className="text-slate-500 text-xl leading-relaxed group-hover:text-slate-400 transition-colors">{description}</p>
        
        <div className="mt-8 flex items-center gap-3 text-orange-500 font-bold opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
          <span className="uppercase tracking-widest text-sm">Explore</span>
          <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </motion.div>
  );
}

export function FeaturesGrid() {
  const features = [
    {
      icon: <Brain className="w-10 h-10" />,
      title: "AI-Powered Design",
      description: "Describe your needs in plain English. Our AI generates comprehensive, validated cloud architectures instantly.",
    },
    {
      icon: <BarChart3 className="w-10 h-10" />,
      title: "Real-time Pricing",
      description: "Live pricing data from GCP. Compare SKUs, regions, and commitment discounts automatically.",
    },
    {
      icon: <Shield className="w-10 h-10" />,
      title: "Security First",
      description: "Built-in compliance checks for SOC2, HIPAA, and ISO 27001. Secure by default.",
    },
    {
      icon: <Code2 className="w-10 h-10" />,
      title: "Code Generation",
      description: "Export to Terraform, Pulumi, or CloudFormation. Go from diagram to deployment in seconds.",
    },
    {
      icon: <Zap className="w-10 h-10" />,
      title: "Lightning Fast",
      description: "Generate complete proposals in minutes, not hours. 10x faster than traditional manual methods.",
    },
    {
      icon: <FileText className="w-10 h-10" />,
      title: "Smart Proposals",
      description: "Auto-generate professional proposals with architecture diagrams, pricing breakdowns, and specs.",
    },
  ];

  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
      {features.map((feature, index) => (
        <FeatureCard
          key={index}
          icon={feature.icon}
          title={feature.title}
          description={feature.description}
          delay={index * 0.1}
        />
      ))}
    </div>
  );
}

export function LargeFeatureCard({ 
  icon, 
  title, 
  description, 
  visual, 
  reverse = false 
}: { 
  icon: ReactNode; 
  title: string; 
  description: string; 
  visual: ReactNode;
  reverse?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 60 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.8 }}
      className={`grid lg:grid-cols-2 gap-16 items-center ${reverse ? 'lg:flex-row-reverse' : ''}`}
    >
      <div className={reverse ? 'lg:order-2' : ''}>
        <div className="w-20 h-20 rounded-2xl bg-orange-500/20 flex items-center justify-center mb-8 shadow-xl shadow-orange-500/10">
          {icon}
        </div>
        <h3 className="text-4xl font-bold text-white mb-6 leading-tight">{title}</h3>
        <p className="text-slate-400 text-xl leading-relaxed mb-8">{description}</p>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-2 text-orange-500 font-bold text-lg group"
        >
          Explore feature <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
        </motion.button>
      </div>
      <div className={`relative ${reverse ? 'lg:order-1' : ''}`}>
        <div className="absolute -inset-4 bg-orange-500/20 rounded-3xl blur-2xl opacity-20" />
        <div className="relative rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
          {visual}
        </div>
      </div>
    </motion.div>
  );
}
