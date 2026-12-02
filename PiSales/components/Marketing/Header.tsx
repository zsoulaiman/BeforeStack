"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, LayoutDashboard, Sparkles, PenTool } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.5 }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled 
          ? "bg-black/80 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/20 py-6" 
          : "bg-transparent py-10"
      }`}
    >
      <div className="max-w-[1400px] mx-auto px-6 sm:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-5 group">
            <motion.div 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-14 h-14 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center shadow-lg shadow-orange-500/20"
            >
              <span className="text-white font-bold text-2xl">π</span>
            </motion.div>
            <span className="font-bold text-3xl tracking-tight text-white group-hover:text-orange-500 transition-colors">PiSales</span>
          </Link>

          {/* Desktop Auth Buttons */}
          <div className="hidden md:flex items-center gap-8">
            {isAuthenticated && (
              <Link 
                href="/platform" 
                className="inline-flex items-center gap-2 px-4 py-2 text-lg font-medium text-slate-300 hover:text-white transition-colors"
              >
                <LayoutDashboard className="w-6 h-6" />
                Dashboard
              </Link>
            )}
            {!isAuthenticated && (
              <Link 
                href="/login" 
                className="px-4 py-2 text-lg font-medium text-slate-300 hover:text-white transition-colors"
              >
                Log in
              </Link>
            )}
            {isAuthenticated && (
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Link 
                  href="/diana/designer" 
                  className="inline-flex items-center gap-3 px-8 py-4 bg-white/10 hover:bg-white/20 text-white text-lg font-bold rounded-2xl transition-all border border-white/20"
                >
                  <PenTool className="w-5 h-5" />
                  Design Architecture
                </Link>
              </motion.div>
            )}
            {!isAuthenticated && (
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Link 
                  href="/signup" 
                  className="inline-flex items-center gap-3 px-8 py-4 bg-orange-600 hover:bg-orange-500 text-white text-lg font-bold rounded-2xl transition-all shadow-lg shadow-orange-500/20"
                >
                  <Sparkles className="w-5 h-5" />
                  Start free trial
                </Link>
              </motion.div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <motion.button 
            whileTap={{ scale: 0.9 }}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
            className="md:hidden p-2 text-slate-300 hover:bg-white/10 rounded-lg transition-colors"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </motion.button>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="md:hidden bg-black/95 backdrop-blur-xl border-t border-white/10 overflow-hidden"
          >
            <div className="px-4 py-6 space-y-4">
              {isAuthenticated && (
                <Link 
                  href="/platform" 
                  className="flex items-center justify-center gap-2 w-full px-4 py-3 text-slate-300 font-medium hover:bg-white/5 rounded-lg"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <LayoutDashboard className="w-5 h-5" />
                  Dashboard
                </Link>
              )}
              {!isAuthenticated && (
                <Link 
                  href="/login" 
                  className="block w-full text-center px-4 py-3 text-base font-medium text-slate-300 hover:bg-white/5 rounded-lg"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Log in
                </Link>
              )}
              {isAuthenticated && (
                <Link 
                  href="/diana/designer" 
                  className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-white/10 hover:bg-white/20 text-white font-bold rounded-lg transition-colors border border-white/20"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <PenTool className="w-5 h-5" />
                  Design Architecture
                </Link>
              )}
              {!isAuthenticated && (
                <Link 
                  href="/signup" 
                  className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-lg transition-colors"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Sparkles className="w-5 h-5" />
                  Start free trial
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
