"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Twitter, Linkedin, Github, Mail, ArrowRight } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-black border-t border-white/10 text-slate-400 font-sans">
      {/* Newsletter Section */}
      <div className="border-b border-white/10 relative overflow-hidden">
        <div className="absolute inset-0 bg-orange-500/5 blur-3xl pointer-events-none" />
        <div className="max-w-[1400px] mx-auto px-6 sm:px-8 py-32">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-12"
          >
            <div className="max-w-2xl">
              <h3 className="text-4xl md:text-5xl font-black text-white mb-6 tracking-tight">Stay ahead of the curve.</h3>
              <p className="text-xl text-slate-400 leading-relaxed">Get exclusive architecture patterns, pricing hacks, and presales strategies delivered to your inbox.</p>
            </div>
            <div className="flex w-full lg:w-auto gap-4 flex-col sm:flex-row">
              <input
                type="email"
                placeholder="Enter your work email"
                className="flex-1 lg:w-[32rem] px-8 py-6 bg-white/5 border border-white/10 rounded-2xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 transition-all text-xl"
              />
              <motion.button 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-10 py-6 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-2xl transition-colors flex items-center justify-center gap-3 text-xl shadow-xl shadow-orange-500/20"
              >
                Subscribe <ArrowRight className="w-6 h-6" />
              </motion.button>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Main Footer */}
      <div className="max-w-[1400px] mx-auto px-6 sm:px-8 py-32">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-20">
          {/* Brand */}
          <div className="md:col-span-5 space-y-10">
            <Link href="/" className="flex items-center gap-5 group">
              <div className="w-16 h-16 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center shadow-lg shadow-orange-500/20 group-hover:scale-105 transition-transform duration-300">
                <span className="text-white font-bold text-3xl">π</span>
              </div>
              <span className="font-bold text-4xl tracking-tight text-white group-hover:text-orange-500 transition-colors">PiSales</span>
            </Link>
            <p className="text-slate-400 text-xl leading-relaxed max-w-lg">
              The #1 AI-powered presales platform for cloud solution architects. Design better solutions, calculate costs instantly, and ship proposals 10x faster.
            </p>
            <div className="flex items-center gap-4">
              {[
                { icon: Twitter, href: "#" },
                { icon: Linkedin, href: "#" },
                { icon: Github, href: "#" },
                { icon: Mail, href: "#" },
              ].map(({ icon: Icon, href }, index) => (
                <motion.a 
                  key={index}
                  href={href} 
                  whileHover={{ scale: 1.1, backgroundColor: "rgba(255, 255, 255, 0.1)" }}
                  whileTap={{ scale: 0.95 }}
                  className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center text-slate-400 hover:text-white transition-all border border-white/5 hover:border-white/20"
                >
                  <Icon className="w-7 h-7" />
                </motion.a>
              ))}
            </div>
          </div>

          {/* Spacer */}
          <div className="hidden md:block md:col-span-1" />

          {/* Quick Links */}
          <div className="md:col-span-3">
            <h4 className="font-bold text-white text-2xl mb-10">Platform</h4>
            <ul className="space-y-6">
              {[
                { label: "Login", href: "/login" },
                { label: "Start Free Trial", href: "/signup" },
                { label: "Pricing", href: "/pricing" },
                { label: "Enterprise", href: "/enterprise" },
                { label: "Dashboard", href: "/platform" },
              ].map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-lg text-slate-400 hover:text-orange-500 transition-colors block">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div className="md:col-span-3">
            <h4 className="font-bold text-white text-2xl mb-10">Company & Legal</h4>
            <ul className="space-y-6">
              {[
                { label: "About Us", href: "#" },
                { label: "Privacy Policy", href: "/privacy" },
                { label: "Terms of Service", href: "/terms" },
                { label: "Security", href: "#" },
                { label: "Contact Support", href: "mailto:support@pisales.io" },
              ].map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-lg text-slate-400 hover:text-orange-500 transition-colors block">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-24 pt-12 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-8">
          <p className="text-lg text-slate-500">
            © {new Date().getFullYear()} PiSales Inc. All rights reserved.
          </p>
          <div className="flex items-center gap-3 text-base font-medium text-slate-500 bg-white/5 px-6 py-3 rounded-full border border-white/5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span>All systems operational</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
