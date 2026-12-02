"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle, ArrowRight, Sparkles, Crown, Rocket } from "lucide-react";
import Link from "next/link";

export default function UpgradeSuccessPage() {
  const [showContent, setShowContent] = useState(false);

  useEffect(() => {
    // Show content after a short delay
    setTimeout(() => setShowContent(true), 500);
  }, []);

  return (
    <div className="min-h-[calc(100vh-120px)] bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: showContent ? 1 : 0, scale: showContent ? 1 : 0.9 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="max-w-lg w-full"
      >
        {/* Success Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 p-8 text-center relative overflow-hidden">
            {/* Background decoration */}
            <div className="absolute inset-0 opacity-20">
              <div className="absolute top-4 left-4 w-20 h-20 rounded-full bg-white/30" />
              <div className="absolute bottom-4 right-4 w-32 h-32 rounded-full bg-white/20" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full bg-white/10" />
            </div>
            
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3, type: "spring", stiffness: 200 }}
              className="relative"
            >
              <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
                <CheckCircle className="w-10 h-10 text-green-500" />
              </div>
            </motion.div>
            
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="relative"
            >
              <h1 className="text-3xl font-bold text-white mb-2">Welcome to PiSales Pro!</h1>
              <p className="text-amber-100">Your subscription is now active</p>
            </motion.div>
          </div>

          {/* Content */}
          <div className="p-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              {/* Features unlocked */}
              <div className="mb-8">
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-500" />
                  What&apos;s Unlocked
                </h3>
                <div className="space-y-3">
                  {[
                    "Full access to Diana AI assistant",
                    "Unlimited architecture designs",
                    "Advanced project management",
                    "Priority customer support",
                  ].map((feature, index) => (
                    <motion.div
                      key={feature}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.9 + index * 0.1 }}
                      className="flex items-center gap-3"
                    >
                      <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      </div>
                      <span className="text-slate-700">{feature}</span>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Quick Start */}
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-2xl p-6 mb-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <Rocket className="w-5 h-5 text-amber-500" />
                  Quick Start
                </h3>
                <p className="text-slate-600 text-sm mb-4">
                  Get started by creating your first project or exploring Diana AI to help you design cloud architectures.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    href="/platform/design-architecture"
                    className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-700 font-medium text-center hover:bg-slate-50 hover:border-slate-300 transition-all"
                  >
                    Design Architecture
                  </Link>
                  <Link
                    href="/platform/presales-bot"
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-amber-500 to-orange-500 rounded-xl text-white font-medium text-center hover:from-amber-600 hover:to-orange-600 transition-all flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Talk to Diana
                  </Link>
                </div>
              </div>

              {/* Go to Dashboard */}
              <Link
                href="/platform"
                className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>

              {/* Receipt note */}
              <p className="text-center text-sm text-slate-500 mt-4">
                A receipt has been sent to your email address
              </p>
            </motion.div>
          </div>
        </div>

        {/* Support link */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="text-center text-sm text-slate-500 mt-6"
        >
          Need help? Contact{" "}
          <a href="mailto:support@pisales.io" className="text-amber-600 hover:text-amber-700">
            support@pisales.io
          </a>
        </motion.p>
      </motion.div>
    </div>
  );
}
