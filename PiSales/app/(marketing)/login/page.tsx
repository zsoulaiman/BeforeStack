"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, CheckCircle2, Rocket, Cpu, FileText, Users } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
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

const features = [
  { icon: Cpu, text: "AI-powered architecture design", color: "from-orange-500 to-amber-500" },
  { icon: FileText, text: "Automated BOM estimation", color: "from-amber-500 to-yellow-500" },
  { icon: Rocket, text: "Instant proposal generation", color: "from-yellow-500 to-orange-500" },
  { icon: Users, text: "Team collaboration tools", color: "from-orange-400 to-rose-500" },
];

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const platform = searchParams.get('platform') || 'public_diana';
    const redirectTo = searchParams.get('redirect') || (platform === 'enterprise_platform' ? '/platform' : platform === 'custom_platform' ? '/platform' : '/diana');

    try {
      await login(formData.email, formData.password, platform);
      router.push(redirectTo);
    } catch (err: any) {
      setError(err.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] flex relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute inset-0 z-0">
        <FloatingDots />
        <GridPattern />
        <GlowOrbs />
        {/* Extra warm glow */}
        <div className="absolute top-1/2 left-1/4 w-[500px] h-[500px] bg-orange-500/10 rounded-full blur-[150px] animate-pulse" />
      </div>

      {/* Left - Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative z-10 flex-col justify-between p-12 lg:p-16">
        <Link href="/" className="flex items-center gap-3 w-fit group">
          <Image 
            src="/pisales.svg" 
            alt="PiSales" 
            width={48} 
            height={48} 
            className="drop-shadow-[0_0_15px_rgba(249,115,22,0.5)] group-hover:drop-shadow-[0_0_20px_rgba(249,115,22,0.7)] transition-all"
          />
          <span className="font-black text-2xl text-white">PiSales</span>
        </Link>
        
        <div className="max-w-lg">
          <h1 className="text-5xl font-black text-white mb-6 leading-tight">
            Welcome back to
            <span className="block text-transparent bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 bg-clip-text">
              PiSales
            </span>
          </h1>
          <p className="text-gray-400 text-xl mb-10 leading-relaxed">
            Continue designing winning cloud solutions with your intelligent architecture assistant.
          </p>
          
          <div className="space-y-5">
            {features.map((feature, idx) => (
              <div key={idx} className="flex items-center gap-4 group">
                <div className={`w-11 h-11 bg-gradient-to-br ${feature.color} rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                  <feature.icon className="w-5 h-5 text-white" />
                </div>
                <span className="text-gray-300 text-lg font-medium">{feature.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-gray-500 text-sm">
          © {new Date().getFullYear()} PiSales. All rights reserved.
        </div>
      </div>

      {/* Right - Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 relative z-10">
        <div className="w-full max-w-md bg-gradient-to-b from-[#141414] to-[#0f0f0f] backdrop-blur-xl border border-orange-500/10 rounded-3xl p-8 shadow-2xl shadow-orange-500/5">
          <div className="lg:hidden mb-8">
            <Link href="/" className="flex items-center gap-3">
              <Image src="/pisales.svg" alt="PiSales" width={40} height={40} className="drop-shadow-[0_0_10px_rgba(249,115,22,0.5)]" />
              <span className="font-black text-xl text-white">PiSales</span>
            </Link>
          </div>

          <h2 className="text-3xl font-black text-white mb-2">Sign in</h2>
          <p className="text-gray-400 mb-8">Access your PiSales account</p>

          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all"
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
                  className="w-full px-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 transition-all pr-12"
                  placeholder="Enter your password"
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

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer hover:text-gray-300 transition-colors">
                <input type="checkbox" className="w-4 h-4 rounded bg-white/5 border-white/10 text-orange-500 focus:ring-orange-500/20" />
                Remember me
              </label>
              <Link href="/forgot-password" className="text-sm text-orange-400 hover:text-orange-300 transition-colors">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40"
            >
              {loading ? "Signing in..." : "Sign In"} 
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
            href={`/api/auth/google?platform=${searchParams.get('platform') || 'public_diana'}&redirect=${searchParams.get('redirect') || '/diana'}`}
            className="w-full py-3.5 bg-white/5 border border-white/10 text-white font-medium rounded-xl hover:bg-white/10 transition-all flex items-center justify-center gap-3"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </a>

          <div className="mt-6 text-center">
            <p className="text-gray-400">
              Don't have an account?{" "}
              <Link href="/signup" className="text-orange-400 font-semibold hover:text-orange-300 transition-colors">
                Start designing
              </Link>
            </p>
          </div>

          <p className="mt-8 text-center text-xs text-gray-600">
            By signing in, you agree to our{" "}
            <Link href="/terms" className="text-gray-500 hover:text-gray-400 underline">Terms of Service</Link> and{" "}
            <Link href="/privacy" className="text-gray-500 hover:text-gray-400 underline">Privacy Policy</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
