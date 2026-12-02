"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, Zap, Shield, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";

const FloatingDots = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.FloatingDots })),
  { ssr: false }
);

const GridPattern = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.GridPattern })),
  { ssr: false }
);

const GlowOrbs = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.GlowOrbs })),
  { ssr: false }
);

const benefits = [
  { icon: Sparkles, text: "AI-Powered Architecture Design" },
  { icon: Shield, text: "Automated Technical Validation" },
  { icon: Zap, text: "Instant Proposal Generation" },
];

export default function DianaSignupPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    username: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.username,
          name: formData.name,
          email: formData.email,
          password: formData.password,
          platform: 'public_diana',
        }),
      });

      if (res.ok) {
        router.push("/diana/login?registered=true");
      } else {
        const data = await res.json();
        setError(data.error || data.detail || "Registration failed");
      }
    } catch (err) {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <FloatingDots />
        <GridPattern />
        <GlowOrbs />
      </div>

      {/* Left - Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative z-10 flex-col justify-between p-12 lg:p-16">
        <Link href="/diana" className="flex items-center gap-3 w-fit">
          <Image src="/pisales.svg" alt="PiSales" width={40} height={40} />
          <span className="font-black text-2xl text-white">Diana</span>
        </Link>
        
        <div className="max-w-lg">
          <div className="w-32 h-32 rounded-full bg-gradient-to-br from-orange-500/20 to-red-500/20 p-1 mb-8">
            <div className="w-full h-full rounded-full overflow-hidden bg-[#1a1f2e]">
              <Image src="/Diana.png" alt="Diana AI" width={128} height={128} className="w-full h-full object-cover" />
            </div>
          </div>
          <h1 className="text-5xl font-black text-white mb-6 leading-tight">
            Meet Diana
            <span className="block text-transparent bg-gradient-to-r from-orange-500 to-orange-400 bg-clip-text">
              Your AI Architect
            </span>
          </h1>
          <p className="text-gray-400 text-xl mb-10 leading-relaxed">
            Design cloud architectures with AI assistance. Validate solutions and generate proposals in minutes.
          </p>
          
          <div className="space-y-6">
            {benefits.map((benefit, idx) => (
              <div key={idx} className="flex items-center gap-4 group">
                <div className="w-12 h-12 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center group-hover:bg-orange-500/10 group-hover:border-orange-500/20 transition-all duration-300">
                  <benefit.icon className="w-6 h-6 text-orange-500" />
                </div>
                <span className="text-gray-300 text-lg font-medium">{benefit.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-gray-600 text-sm">
          © {new Date().getFullYear()} PiSales. All rights reserved.
        </div>
      </div>

      {/* Right - Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 relative z-10">
        <div className="w-full max-w-md bg-[#0a0a0a]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
          <div className="lg:hidden mb-8">
            <Link href="/diana" className="flex items-center gap-3">
              <Image src="/pisales.svg" alt="PiSales" width={32} height={32} />
              <span className="font-black text-xl text-white">Diana</span>
            </Link>
          </div>

          <h2 className="text-3xl font-black text-white mb-2">Create account</h2>
          <p className="text-gray-400 mb-8">Get 10 free requests to try Diana AI</p>

          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Username</label>
                <input
                  type="text"
                  required
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all"
                  placeholder="johndoe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all"
                  placeholder="John Doe"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all"
                placeholder="john@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all pr-12"
                  placeholder="Create a strong password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Confirm Password</label>
              <input
                type="password"
                required
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all"
                placeholder="Confirm your password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 mt-2"
            >
              {loading ? "Creating account..." : "Start Designing"} 
              {!loading && <ArrowRight className="w-5 h-5" />}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-[#0a0a0a] text-gray-500">or continue with</span>
            </div>
          </div>

          <a
            href="/api/auth/google?platform=public_diana&redirect=/diana"
            className="w-full py-3.5 bg-white/5 border border-white/10 text-white font-medium rounded-xl hover:bg-white/10 transition-all flex items-center justify-center gap-3"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Sign up with Google
          </a>

          <div className="mt-8 text-center">
            <p className="text-gray-400">
              Already have an account?{" "}
              <Link href="/diana/login" className="text-orange-400 font-semibold hover:text-orange-300 transition-colors">
                Sign in
              </Link>
            </p>
          </div>

          <div className="mt-4 text-center">
            <Link href="/diana" className="text-sm text-gray-500 hover:text-gray-400 transition-colors">
              ← Back to Diana
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
