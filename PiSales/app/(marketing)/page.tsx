"use client";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { 
  Sparkles, ArrowRight, CheckCircle2, MessageSquare,
  Globe, Target, Shield, Calendar, Twitter, Linkedin, Github, Mail,
  Zap, Play, Star, Building2, Layers, FileCode, DollarSign, Cloud
} from "lucide-react";
import StructuredData from "@/components/Landing/StructuredData";
import { BackgroundBeams } from "@/components/Landing/New/BackgroundBeams";

import { HeroTerminal } from "@/components/Landing/New/HeroTerminal";

const ArchitectureVariants = dynamic(
  () => import("@/components/Landing/ArchitectureVariants"),
  { ssr: false, loading: () => <div className="w-full h-64 bg-[#141414] rounded-2xl animate-pulse" /> }
);

const platformFeatures = [
  { 
    icon: Globe, 
    title: "Multi-Cloud Architecture Design", 
    description: "Design architectures across GCP, AWS and Azure with intelligent suggestions and automated diagramming.",
    platforms: ["GCP", "AWS", "Azure"]
  },
  { 
    icon: MessageSquare, 
    title: "AI-Powered Requirements Gathering", 
    description: "Diana extracts technical requirements through natural conversation, turning ambiguity into concrete specs."
  },
  { 
    icon: DollarSign, 
    title: "Automated BOM Estimation", 
    description: "Instant Bill of Materials generation with live pricing from official cloud APIs. Validate budgets in real-time."
  },
  { 
    icon: Layers, 
    title: "Visual Architecture Designer", 
    description: "Drag-and-drop 50+ cloud services. Validate connections and export to PNG, SVG or PDF."
  },
  { 
    icon: FileCode, 
    title: "Proposal Generation", 
    description: "Auto-generate professional proposals with technical specs, architecture diagrams, and implementation plans."
  },
  { 
    icon: Shield, 
    title: "Enterprise Security", 
    description: "SSO/SAML, RBAC, audit logging, and SOC 2 Type II compliance for enterprise deployments."
  },
];

const testimonials = [
  {
    quote: "PiSales cut our proposal time from 2 weeks to 2 days. Diana understands complex requirements instantly.",
    author: "Sarah Chen",
    role: "Cloud Solutions Architect",
    company: "TechCorp",
    avatar: "SC"
  },
  {
    quote: "The automated diagramming is a game-changer. No more hours spent aligning boxes in Visio.",
    author: "Marcus Johnson",
    role: "Presales Engineer",
    company: "CloudFirst",
    avatar: "MJ"
  },
  {
    quote: "Finally, an AI that actually understands cloud architecture. Diana feels like a senior architect on my team.",
    author: "Elena Rodriguez",
    role: "Sales Engineering Lead",
    company: "DataScale",
    avatar: "ER"
  },
];

const stats = [
  { value: "10x", label: "Faster Proposals" },
  { value: "100%", label: "Architecture Consistency" },
  { value: "50+", label: "Cloud Services" },
  { value: "24/7", label: "AI Architect" },
];

const aiCapabilities = [
  {
    icon: "/icons/ai/coordinator.svg",
    title: "Multi-Agent Architectures",
    description: "Design sophisticated multi-agent systems with coordinators, subagents, and iterative refinement loops."
  },
  {
    icon: "/icons/ai/agentic-loop.svg",
    title: "Agentic Loop Design",
    description: "Visualize LLM reasoning loops with tool integration, MCP patterns, and human-in-the-loop workflows."
  },
  {
    icon: "/icons/ai/mcp-server.svg",
    title: "MCP Integration",
    description: "Model Context Protocol patterns for connecting agents to databases, APIs, and external services."
  },
  {
    icon: "/icons/ai/rag.svg",
    title: "RAG Architectures",
    description: "Design retrieval-augmented generation systems with vector stores, embeddings, and knowledge bases."
  },
];

const howItWorks = [
  {
    step: "01",
    title: "Describe Your Requirements",
    description: "Tell Diana about your project in plain English. She understands complex cloud requirements and asks clarifying questions.",
    icon: MessageSquare,
    color: "from-orange-500 to-red-600",
  },
  {
    step: "02",
    title: "Get Architecture Instantly",
    description: "Diana designs a complete multi-cloud architecture with best practices, security considerations, and optimized configurations.",
    icon: Layers,
    color: "from-amber-500 to-orange-600",
  },
  {
    step: "03",
    title: "Validate & Estimate",
    description: "Automatically generate a Bill of Materials (BOM) with technical validation. Ensure your design is feasible and within budget.",
    icon: CheckCircle2,
    color: "from-yellow-500 to-amber-600",
  },
  {
    step: "04",
    title: "Generate & Win",
    description: "Export professional proposals, architecture diagrams, and Terraform code. Close deals faster with confidence.",
    icon: Target,
    color: "from-orange-500 to-rose-600",
  },
];

const useCases = [
  {
    title: "Enterprise Migration",
    description: "Plan complex migrations from on-prem to cloud with detailed architecture diagrams and security compliance checks.",
    icon: Building2,
    stats: "60% faster planning",
  },
  {
    title: "Startup MVPs",
    description: "Design scalable, production-ready architectures that follow well-architected framework best practices.",
    icon: Zap,
    stats: "2x faster shipping",
  },
  {
    title: "Multi-Cloud Strategy",
    description: "Compare AWS, GCP, and Azure services side-by-side to choose the best components for your specific workload.",
    icon: Globe,
    stats: "3x faster decisions",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      <StructuredData />
      
      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center overflow-hidden bg-[#0a0a0a]" aria-label="Hero">
        <BackgroundBeams />
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-32 z-10">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Left content */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
            >
              <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold text-white mb-8 leading-[1.1] tracking-tight">
                Design Cloud
                <br />
                <span className="text-[#F97316]">
                  Architectures
                </span>
                <br />
                10x Faster.
              </h1>
              
              <p className="text-lg md:text-xl text-gray-400 mb-10 max-w-xl leading-relaxed">
                Meet <span className="text-white font-semibold">Diana</span> — your AI architect that designs multi-cloud solutions, 
                automates technical validation, and creates winning proposals in minutes.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 mb-12">
                <Link 
                  href="/diana"
                  className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all shadow-xl shadow-orange-500/20"
                >
                  Get Started Free
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <a 
                  href="https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#1a1a1a] border border-gray-700 text-white font-semibold rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all"
                >
                  <Play className="w-5 h-5" />
                  Watch Demo
                </a>
              </div>

              {/* Quick stats */}
              <div className="flex items-center gap-8 text-sm">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#F97316]" />
                  <span className="text-gray-400">Free to start</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#F97316]" />
                  <span className="text-gray-400">No credit card</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#F97316]" />
                  <span className="text-gray-400">Multi-cloud</span>
                </div>
              </div>
            </motion.div>

            {/* Right - Terminal Showcase */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="hidden lg:block relative"
            >
              <div className="relative z-10 transform scale-105 hover:scale-110 transition-transform duration-700">
                <HeroTerminal />
              </div>

              {/* Background Glow */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-[#F97316]/10 blur-[100px] -z-10" />
              
              {/* Floating Elements */}
              <motion.div
                className="absolute -top-12 -right-12 text-[#F97316]"
                animate={{ y: [0, -10, 0], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 3, repeat: Infinity }}
              >
                <Sparkles className="w-8 h-8" />
              </motion.div>
              
              <motion.div
                className="absolute -bottom-8 -left-8 text-blue-500"
                animate={{ y: [0, 10, 0], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 4, repeat: Infinity, delay: 1 }}
              >
                <Cloud className="w-8 h-8" />
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Stats Bar - milkstraw style */}
      <section className="py-16 bg-[#0a0a0a]" aria-label="Statistics">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat, i) => (
              <motion.div
                key={i}
                className="text-center p-6 bg-[#141414] border border-gray-800/50 rounded-xl"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
              >
                <div className="text-4xl md:text-5xl font-bold text-[#F97316] mb-2">{stat.value}</div>
                <div className="text-sm text-gray-500 font-medium">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section - milkstraw style */}
      <section id="features" className="py-24 bg-[#0a0a0a] relative overflow-hidden" aria-label="Features">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              Everything You Need to{" "}
              <span className="text-[#F97316]">Win Deals</span>
            </h2>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto">
              A complete toolkit for cloud presales professionals
            </p>
          </motion.header>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {platformFeatures.map((feature, idx) => (
              <motion.article
                key={idx}
                className="group p-8 bg-[#141414] border border-gray-800/50 rounded-2xl hover:border-[#F97316]/30 transition-all duration-300"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                viewport={{ once: true }}
                whileHover={{ y: -5 }}
              >
                <div className="w-14 h-14 bg-[#1a1a1a] border border-gray-800 rounded-xl flex items-center justify-center mb-5 group-hover:border-[#F97316]/30 transition-colors">
                  <feature.icon className="w-7 h-7 text-[#F97316]" />
                </div>
                <h3 className="text-xl font-semibold text-white mb-3">{feature.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{feature.description}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section - milkstraw style */}
      <section className="py-24 bg-[#0d0d0d] relative overflow-hidden" aria-label="How It Works">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              How <span className="text-[#F97316]">Diana</span> Works
            </h2>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto">
              From requirements to winning proposal in minutes, not weeks
            </p>
          </motion.header>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {howItWorks.map((item, idx) => (
              <motion.div
                key={idx}
                className="relative group"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.15 }}
                viewport={{ once: true }}
              >
                {/* Connector line */}
                {idx < howItWorks.length - 1 && (
                  <div className="hidden lg:block absolute top-12 left-[60%] w-[80%] h-0.5 bg-gradient-to-r from-gray-700 to-transparent" />
                )}
                
                <div className="p-6 bg-[#141414] border border-gray-800/50 rounded-2xl hover:border-[#F97316]/30 transition-all duration-300 h-full">
                  <div className="w-14 h-14 bg-[#1a1a1a] border border-gray-800 rounded-xl flex items-center justify-center mb-4 group-hover:border-[#F97316]/30 transition-colors">
                    <item.icon className="w-7 h-7 text-[#F97316]" />
                  </div>
                  <div className="text-xs font-bold text-[#F97316] mb-2 tracking-wider">STEP {item.step}</div>
                  <h3 className="text-lg font-semibold text-white mb-2">{item.title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{item.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Visual Feature Showcases with Background Images - like milkstraw.ai */}
      <section className="py-24 bg-[#0a0a0a] relative overflow-hidden" aria-label="Product Showcases">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Feature 1: Visual Architecture Design */}
          <div className="grid lg:grid-cols-2 gap-12 items-center mb-24">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              viewport={{ once: true }}
            >
              <h3 className="text-3xl md:text-4xl font-bold text-white mb-4">
                Visual Architecture Design
              </h3>
              <p className="text-gray-400 mb-6 leading-relaxed">
                Drag-and-drop over 50+ cloud services to design robust architectures. 
                Diana validates your connections in real-time and suggests best practices for reliability and security.
              </p>
              <a href="#" className="text-[#F97316] font-medium inline-flex items-center gap-2 hover:gap-3 transition-all">
                Start designing <ArrowRight className="w-4 h-4" />
              </a>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              viewport={{ once: true }}
            >
              <ArchitectureVariants variant="diagram" />
            </motion.div>
          </div>

          {/* Feature 2: Auto-Generate Proposals */}
          <div className="grid lg:grid-cols-2 gap-12 items-center mb-24">
            <motion.div
              className="order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              viewport={{ once: true }}
            >
              <ArchitectureVariants variant="proposal" />
            </motion.div>
            <motion.div
              className="order-1 lg:order-2"
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              viewport={{ once: true }}
            >
              <h3 className="text-3xl md:text-4xl font-bold text-white mb-4">
                Auto-Generate Proposals
              </h3>
              <p className="text-gray-400 mb-6 leading-relaxed">
                Turn your diagrams into professional proposals instantly. 
                Diana generates technical specifications, pricing breakdowns, and implementation plans automatically.
              </p>
              <a href="#" className="text-[#F97316] font-medium inline-flex items-center gap-2 hover:gap-3 transition-all">
                See proposal templates <ArrowRight className="w-4 h-4" />
              </a>
            </motion.div>
          </div>

          {/* Feature 3: Export to Code */}
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              viewport={{ once: true }}
            >
              <h3 className="text-3xl md:text-4xl font-bold text-white mb-4">
                Export to Terraform & More
              </h3>
              <p className="text-gray-400 mb-6 leading-relaxed">
                Go from design to deployment in minutes. Export your architectures to Terraform, 
                Python Diagrams, or presentation-ready slides with a single click.
              </p>
              <a href="#" className="text-[#F97316] font-medium inline-flex items-center gap-2 hover:gap-3 transition-all">
                View export options <ArrowRight className="w-4 h-4" />
              </a>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              viewport={{ once: true }}
            >
              <ArchitectureVariants variant="export" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* AI Architecture Capabilities - milkstraw style */}
      <section className="py-24 bg-[#0d0d0d] relative" aria-label="AI Capabilities">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#F97316]/10 border border-[#F97316]/20 rounded-full mb-6">
              <Sparkles className="w-4 h-4 text-[#F97316]" />
              <span className="text-sm text-[#F97316] font-medium">NEW: AI/ML Architecture Mode</span>
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              Design <span className="text-[#F97316]">AI Agent Systems</span>
            </h2>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto">
              Diana is now an expert AI/ML Solution Architect. Design multi-agent systems, agentic loops, and enterprise AI architectures.
            </p>
          </motion.header>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {aiCapabilities.map((cap, idx) => (
              <motion.div
                key={idx}
                className="p-6 bg-[#141414] border border-gray-800/50 rounded-2xl hover:border-[#F97316]/30 transition-all duration-300"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                viewport={{ once: true }}
                whileHover={{ y: -5 }}
              >
                <div className="w-14 h-14 bg-[#1a1a1a] border border-gray-800 rounded-xl flex items-center justify-center mb-4">
                  <Image src={cap.icon} alt={cap.title} width={32} height={32} unoptimized className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{cap.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{cap.description}</p>
              </motion.div>
            ))}
          </div>

          <motion.div
            className="mt-12 text-center"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            viewport={{ once: true }}
          >
            <Link 
              href="/diana"
              className="inline-flex items-center gap-2 px-8 py-4 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all shadow-lg shadow-orange-500/20"
            >
              <Sparkles className="w-5 h-5" />
              Try AI Architect Mode
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Use Cases Section - milkstraw style */}
      <section id="use-cases" className="py-24 bg-[#0d0d0d] relative" aria-label="Use Cases">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              Built for <span className="text-[#F97316]">Every Scenario</span>
            </h2>
            <p className="text-lg text-gray-400">
              Whether you&apos;re migrating enterprises or building startups
            </p>
          </motion.header>

          <div className="grid md:grid-cols-3 gap-8">
            {useCases.map((useCase, idx) => (
              <motion.div
                key={idx}
                className="relative p-8 bg-[#141414] border border-gray-800/50 rounded-2xl overflow-hidden group hover:border-[#F97316]/30 transition-all duration-300"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                viewport={{ once: true }}
                whileHover={{ y: -5 }}
              >
                <div className="relative">
                  <div className="w-14 h-14 bg-[#1a1a1a] border border-gray-800 rounded-xl flex items-center justify-center mb-5 group-hover:border-[#F97316]/30 transition-colors">
                    <useCase.icon className="w-7 h-7 text-[#F97316]" />
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-3">{useCase.title}</h3>
                  <p className="text-gray-400 mb-4 leading-relaxed">{useCase.description}</p>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#F97316]/10 border border-[#F97316]/20 rounded-full">
                    <CheckCircle2 className="w-4 h-4 text-[#F97316]" />
                    <span className="text-sm text-[#F97316] font-medium">{useCase.stats}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section - milkstraw style */}
      <section className="py-24 bg-[#0a0a0a] relative" aria-label="Testimonials">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              What Our Users <span className="text-[#F97316]">Say</span>
            </h2>
          </motion.header>

          <div className="grid md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, idx) => (
              <motion.blockquote
                key={idx}
                className="relative p-8 bg-[#141414] border border-gray-800/50 rounded-2xl hover:border-[#F97316]/30 transition-all duration-300"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                viewport={{ once: true }}
              >
                <div className="flex items-center gap-1 mb-4">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 text-[#F97316] fill-[#F97316]" />
                  ))}
                </div>
                <p className="text-gray-300 mb-6 leading-relaxed">&ldquo;{testimonial.quote}&rdquo;</p>
                <footer className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#F97316] rounded-full flex items-center justify-center text-white font-semibold text-sm">
                    {testimonial.avatar}
                  </div>
                  <div>
                    <cite className="text-white font-medium not-italic">{testimonial.author}</cite>
                    <p className="text-sm text-gray-500">{testimonial.role}, {testimonial.company}</p>
                  </div>
                </footer>
              </motion.blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section - milkstraw style */}
      <section id="pricing" className="py-24 bg-[#0d0d0d] relative" aria-label="Pricing">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.header
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              Simple, Transparent <span className="text-[#F97316]">Pricing</span>
            </h2>
            <p className="text-lg text-gray-400">
              Start free, upgrade when you need more
            </p>
          </motion.header>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Free Plan */}
            <motion.div
              className="relative p-8 bg-[#141414] border border-gray-800/50 rounded-2xl hover:border-gray-700 transition-all duration-300"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              viewport={{ once: true }}
            >
              <h3 className="text-xl font-bold text-white mb-2">Free</h3>
              <p className="text-gray-500 text-sm mb-4">Get started with Diana AI</p>
              <div className="mb-6">
                <span className="text-5xl font-bold text-white">$0</span>
                <span className="text-gray-500 ml-2">/forever</span>
              </div>
              <ul className="space-y-3 mb-8">
                {["Chat with Diana AI", "Design cloud architectures", "10 requests per month", "Basic templates"].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-gray-300">
                    <CheckCircle2 className="w-4 h-4 text-[#F97316] flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/diana"
                className="block w-full text-center py-3.5 bg-[#1a1a1a] border border-gray-700 text-white font-semibold rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all"
              >
                Get Started Free
              </Link>
            </motion.div>

            {/* Enterprise Plan */}
            <motion.div
              className="relative p-8 bg-[#141414] border border-[#F97316]/30 rounded-2xl"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              viewport={{ once: true }}
            >
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-[#F97316] text-white text-xs font-semibold rounded-full">
                Recommended
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Enterprise</h3>
              <p className="text-gray-500 text-sm mb-4">Full platform access for teams</p>
              <div className="mb-6">
                <span className="text-5xl font-bold text-white">Custom</span>
              </div>
              <ul className="space-y-3 mb-8">
                {["Unlimited AI requests", "Full platform access", "Multi-cloud support", "Team collaboration", "SSO & security", "Priority support"].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-gray-300">
                    <CheckCircle2 className="w-4 h-4 text-[#F97316] flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <a
                href="https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true"
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center py-3.5 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all shadow-lg shadow-orange-500/20"
              >
                Schedule a Call
              </a>
            </motion.div>
          </div>
        </div>
      </section>

      {/* CTA Section - milkstraw style */}
      <section className="py-24 bg-[#0a0a0a] relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-[#F97316]/5 rounded-full blur-[120px]" />
        </div>
        
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6 tracking-tight">
              Ready to Transform Your<br />Cloud Workflow?
            </h2>
            <p className="text-lg text-gray-400 mb-10 max-w-xl mx-auto">
              Start chatting with Diana today — no credit card required.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link 
                href="/diana"
                className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all shadow-xl shadow-orange-500/20"
              >
                <MessageSquare className="w-5 h-5" />
                Chat with Diana
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a 
                href="https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#1a1a1a] border border-gray-700 text-white font-semibold rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all"
              >
                <Calendar className="w-5 h-5" />
                Schedule Enterprise Demo
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer - milkstraw style */}
      <footer className="py-12 bg-[#0a0a0a] border-t border-gray-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <Image src="/pisales.svg" alt="PiSales" width={32} height={32} />
              <span className="font-bold text-xl text-white tracking-tight">PiSales</span>
            </div>
            <div className="flex items-center gap-3">
              <a href="#" className="w-10 h-10 bg-[#141414] border border-gray-800 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#F97316] hover:border-[#F97316]/30 transition-all">
                <Twitter className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 bg-[#141414] border border-gray-800 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#F97316] hover:border-[#F97316]/30 transition-all">
                <Linkedin className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 bg-[#141414] border border-gray-800 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#F97316] hover:border-[#F97316]/30 transition-all">
                <Github className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 bg-[#141414] border border-gray-800 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#F97316] hover:border-[#F97316]/30 transition-all">
                <Mail className="w-5 h-5" />
              </a>
            </div>
            <p className="text-sm text-gray-500">
              © {new Date().getFullYear()} PiSales. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
