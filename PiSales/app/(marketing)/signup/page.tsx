"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, Shield, Cpu, Rocket, Check, X, Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";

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
  { icon: Cpu, text: "AI-Powered Architecture Design", color: "from-orange-500 to-amber-500" },
  { icon: Shield, text: "Automated Technical Validation", color: "from-amber-500 to-yellow-500" },
  { icon: Rocket, text: "Instant Proposal Generation", color: "from-yellow-500 to-orange-500" },
];

// Form step configuration
const formSteps = [
  { id: 'identity', label: 'Identity', fields: ['username', 'name'] },
  { id: 'contact', label: 'Contact', fields: ['email'] },
  { id: 'security', label: 'Security', fields: ['password', 'confirmPassword'] },
];

// Password strength calculation
const calculatePasswordStrength = (password: string): { score: number; label: string; color: string } => {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  
  const levels = [
    { score: 0, label: 'Very Weak', color: '#ef4444' },
    { score: 1, label: 'Weak', color: '#f97316' },
    { score: 2, label: 'Fair', color: '#eab308' },
    { score: 3, label: 'Good', color: '#84cc16' },
    { score: 4, label: 'Strong', color: '#22c55e' },
    { score: 5, label: 'Very Strong', color: '#10b981' },
  ];
  
  const level = levels[Math.min(score, levels.length - 1)] ?? levels[0]!;
  return { score: Math.min(score, 5), label: level.label, color: level.color };
};

export default function SignupPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    username: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [focusedField, setFocusedField] = useState<string | null>(null);
  
  // Calculate current step based on filled fields
  const getCurrentStep = () => {
    if (!formData.username && !formData.name) return 0;
    if (!formData.email) return 1;
    return 2;
  };
  
  const currentStep = getCurrentStep();
  
  // Password strength
  const passwordStrength = useMemo(() => calculatePasswordStrength(formData.password), [formData.password]);
  
  // Field completion status
  const fieldStatus = {
    username: formData.username.length >= 3,
    name: formData.name.length >= 2,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email),
    password: formData.password.length >= 8 && passwordStrength.score >= 3,
    confirmPassword: formData.confirmPassword === formData.password && formData.confirmPassword.length > 0,
  };
  
  // Overall progress
  const completedFields = Object.values(fieldStatus).filter(Boolean).length;
  const progress = (completedFields / 5) * 100;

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
        // Redirect to login page - user can now login immediately
        router.push('/login?registered=true');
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
    <div className="min-h-screen bg-gradient-to-br from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] flex relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute inset-0 z-0">
        <FloatingDots />
        <GridPattern />
        <GlowOrbs />
        {/* Extra warm glow */}
        <div className="absolute top-1/3 left-1/3 w-[600px] h-[600px] bg-orange-500/8 rounded-full blur-[180px] animate-pulse" />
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
            Design Cloud
            <span className="block text-transparent bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 bg-clip-text">
              Architectures Faster
            </span>
          </h1>
          <p className="text-gray-400 text-xl mb-10 leading-relaxed">
            Join thousands of solution architects using Diana AI to design, validate, and document cloud solutions.
          </p>
          
          <div className="space-y-5">
            {benefits.map((benefit, idx) => (
              <div key={idx} className="flex items-center gap-4 group">
                <div className={`w-12 h-12 bg-gradient-to-br ${benefit.color} rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                  <benefit.icon className="w-6 h-6 text-white" />
                </div>
                <span className="text-gray-300 text-lg font-medium">{benefit.text}</span>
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

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <h2 className="text-3xl font-black text-white mb-2">Create account</h2>
            <p className="text-gray-400 mb-4">Start designing architectures in minutes</p>
          </motion.div>

          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs text-gray-500">Progress</span>
              <span className="text-xs text-orange-400 font-medium">{Math.round(progress)}%</span>
            </div>
            <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              />
            </div>
            {/* Step indicators */}
            <div className="flex justify-between mt-3">
              {formSteps.map((step, idx) => (
                <motion.div
                  key={step.id}
                  className="flex items-center gap-1.5"
                  initial={{ opacity: 0.5 }}
                  animate={{ opacity: currentStep >= idx ? 1 : 0.5 }}
                >
                  <div className={`w-2 h-2 rounded-full transition-colors ${
                    currentStep > idx ? 'bg-green-500' : 
                    currentStep === idx ? 'bg-orange-500' : 'bg-white/20'
                  }`} />
                  <span className={`text-xs ${
                    currentStep >= idx ? 'text-gray-300' : 'text-gray-600'
                  }`}>{step.label}</span>
                </motion.div>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -10, height: 0 }}
                className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-sm"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username & Name Row */}
            <motion.div 
              className="grid grid-cols-2 gap-4"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
            >
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Username</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    onFocus={() => setFocusedField('username')}
                    onBlur={() => setFocusedField(null)}
                    className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none transition-all pr-10 ${
                      fieldStatus.username ? 'border-green-500/50 focus:border-green-500' : 
                      focusedField === 'username' ? 'border-orange-500/50 focus:ring-2 focus:ring-orange-500/20' : 
                      'border-white/10'
                    }`}
                    placeholder="johndoe"
                  />
                  <AnimatePresence>
                    {fieldStatus.username && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        className="absolute right-3 top-1/2 -translate-y-1/2"
                      >
                        <Check className="w-4 h-4 text-green-500" />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    onFocus={() => setFocusedField('name')}
                    onBlur={() => setFocusedField(null)}
                    className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none transition-all pr-10 ${
                      fieldStatus.name ? 'border-green-500/50 focus:border-green-500' : 
                      focusedField === 'name' ? 'border-orange-500/50 focus:ring-2 focus:ring-orange-500/20' : 
                      'border-white/10'
                    }`}
                    placeholder="John Doe"
                  />
                  <AnimatePresence>
                    {fieldStatus.name && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        className="absolute right-3 top-1/2 -translate-y-1/2"
                      >
                        <Check className="w-4 h-4 text-green-500" />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>

            {/* Email Field */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.2 }}
            >
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Email</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none transition-all pr-10 ${
                    fieldStatus.email ? 'border-green-500/50 focus:border-green-500' : 
                    focusedField === 'email' ? 'border-orange-500/50 focus:ring-2 focus:ring-orange-500/20' : 
                    'border-white/10'
                  }`}
                  placeholder="john@company.com"
                />
                <AnimatePresence>
                  {fieldStatus.email && (
                    <motion.div
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                    >
                      <Check className="w-4 h-4 text-green-500" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Password Field */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.3 }}
            >
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none transition-all pr-12 ${
                    fieldStatus.password ? 'border-green-500/50 focus:border-green-500' : 
                    focusedField === 'password' ? 'border-orange-500/50 focus:ring-2 focus:ring-orange-500/20' : 
                    'border-white/10'
                  }`}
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
              
              {/* Password Strength Indicator */}
              <AnimatePresence>
                {formData.password && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-2"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: passwordStrength.color }}
                          initial={{ width: 0 }}
                          animate={{ width: `${(passwordStrength.score / 5) * 100}%` }}
                          transition={{ duration: 0.3 }}
                        />
                      </div>
                      <span className="text-xs font-medium" style={{ color: passwordStrength.color }}>
                        {passwordStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 mt-2">
                      {[
                        { label: '8+ chars', met: formData.password.length >= 8 },
                        { label: 'Uppercase', met: /[A-Z]/.test(formData.password) },
                        { label: 'Number', met: /[0-9]/.test(formData.password) },
                      ].map((req) => (
                        <div key={req.label} className="flex items-center gap-1 text-xs">
                          {req.met ? (
                            <Check className="w-3 h-3 text-green-500" />
                          ) : (
                            <X className="w-3 h-3 text-gray-600" />
                          )}
                          <span className={req.met ? 'text-green-400' : 'text-gray-500'}>{req.label}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Confirm Password Field */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.4 }}
            >
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Confirm Password</label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  onFocus={() => setFocusedField('confirmPassword')}
                  onBlur={() => setFocusedField(null)}
                  className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none transition-all pr-12 ${
                    fieldStatus.confirmPassword ? 'border-green-500/50 focus:border-green-500' : 
                    formData.confirmPassword && !fieldStatus.confirmPassword ? 'border-red-500/50' :
                    focusedField === 'confirmPassword' ? 'border-orange-500/50 focus:ring-2 focus:ring-orange-500/20' : 
                    'border-white/10'
                  }`}
                  placeholder="Confirm your password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <AnimatePresence>
                {formData.confirmPassword && (
                  <motion.p
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className={`mt-1.5 text-xs flex items-center gap-1 ${
                      fieldStatus.confirmPassword ? 'text-green-400' : 'text-red-400'
                    }`}
                  >
                    {fieldStatus.confirmPassword ? (
                      <><Check className="w-3 h-3" /> Passwords match</>
                    ) : (
                      <><X className="w-3 h-3" /> Passwords do not match</>
                    )}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Submit Button */}
            <motion.button
              type="submit"
              disabled={loading || progress < 100}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.5 }}
              whileHover={{ scale: loading ? 1 : 1.02 }}
              whileTap={{ scale: loading ? 1 : 0.98 }}
              className={`w-full py-3.5 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 mt-2 ${
                progress >= 100
                  ? 'bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40'
                  : 'bg-white/10 cursor-not-allowed'
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Start Designing</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </motion.button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-[#111] text-gray-500">or continue with</span>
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

          <div className="mt-6 text-center">
            <p className="text-gray-400">
              Already have an account?{" "}
              <Link href="/login" className="text-orange-400 font-semibold hover:text-orange-300 transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
