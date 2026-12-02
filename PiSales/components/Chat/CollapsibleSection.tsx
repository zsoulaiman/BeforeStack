"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";

interface CollapsibleSectionProps {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string | number;
  variant?: "default" | "success" | "warning" | "info";
}

const variantStyles = {
  default: {
    header: "bg-white/5 hover:bg-white/10 text-orange-200 border-b border-white/5",
    content: "bg-black/20",
    badge: "bg-orange-500/20 text-orange-300",
    icon: "text-orange-400",
  },
  success: {
    header: "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 border-b border-emerald-500/10",
    content: "bg-black/20",
    badge: "bg-emerald-500/20 text-emerald-300",
    icon: "text-emerald-400",
  },
  warning: {
    header: "bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 border-b border-amber-500/10",
    content: "bg-black/20",
    badge: "bg-amber-500/20 text-amber-300",
    icon: "text-amber-400",
  },
  info: {
    header: "bg-blue-500/10 hover:bg-blue-500/20 text-blue-200 border-b border-blue-500/10",
    content: "bg-black/20",
    badge: "bg-blue-500/20 text-blue-300",
    icon: "text-blue-400",
  },
};

export default function CollapsibleSection({
  title,
  icon,
  children,
  defaultOpen = false,
  badge,
  variant = "default",
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const styles = variantStyles[variant];

  return (
    <div className="rounded-xl overflow-hidden border border-white/10 shadow-sm hover:shadow-md transition-shadow my-2">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium transition-colors ${styles.header}`}
      >
        <div className="flex items-center gap-2">
          {icon}
          <span>{title}</span>
          {badge !== undefined && (
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${styles.badge}`}>
              {badge}
            </span>
          )}
        </div>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-4 h-4" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`overflow-hidden ${styles.content}`}
          >
            {/* Added max-height and hidden scrollbar for long content */}
            <div className="px-4 py-3 text-sm text-slate-700 leading-relaxed max-h-[400px] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
