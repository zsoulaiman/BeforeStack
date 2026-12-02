"use client";
import { motion } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Check, X, AlertCircle, Shield, Loader2 } from "lucide-react";

// Password strength calculation (client-side mirror of server validation)
interface PasswordStrength {
  score: number; // 0-5
  label: string;
  color: string;
  errors: string[];
  suggestions: string[];
}

const COMMON_PASSWORDS = new Set([
  'password', '123456', '12345678', 'qwerty', 'abc123', 'monkey', '1234567',
  'letmein', 'trustno1', 'dragon', 'baseball', 'iloveyou', 'master', 'sunshine',
  'password1', 'password123', 'admin', 'welcome', 'login', 'admin123',
]);

const calculatePasswordStrength = (
  password: string,
  email: string,
  name: string
): PasswordStrength => {
  const errors: string[] = [];
  const suggestions: string[] = [];
  let score = 0;

  // Length check
  if (password.length < 12) {
    errors.push('At least 12 characters');
  } else {
    score += 1;
    if (password.length >= 16) score += 0.5;
  }

  // Uppercase check
  if (!/[A-Z]/.test(password)) {
    errors.push('One uppercase letter');
  } else {
    score += 0.75;
  }

  // Lowercase check
  if (!/[a-z]/.test(password)) {
    errors.push('One lowercase letter');
  } else {
    score += 0.75;
  }

  // Number check
  if (!/[0-9]/.test(password)) {
    errors.push('One number');
  } else {
    score += 0.75;
  }

  // Special character check
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
    errors.push('One special character (!@#$%...)');
  } else {
    score += 0.75;
  }

  // Common password check
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    errors.push('Not a common password');
    score = Math.max(0, score - 2);
  }

  // Email/name in password check
  const emailLocal = email.split('@')[0]?.toLowerCase() || '';
  if (emailLocal.length > 2 && password.toLowerCase().includes(emailLocal)) {
    errors.push('Cannot contain your email');
    score = Math.max(0, score - 1);
  }

  const nameParts = name.toLowerCase().split(/\s+/);
  for (const part of nameParts) {
    if (part.length > 2 && password.toLowerCase().includes(part)) {
      errors.push('Cannot contain your name');
      score = Math.max(0, score - 1);
      break;
    }
  }

  // Sequential character check
  if (/(.)\1{2,}/.test(password)) {
    suggestions.push('Avoid repeated characters');
  }

  const finalScore = Math.min(5, Math.round(score));
  
  const labels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
  const colors = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#22c55e', '#10b981'];

  return {
    score: finalScore,
    label: labels[finalScore] || 'Very Weak',
    color: colors[finalScore] || '#ef4444',
    errors,
    suggestions,
  };
};

const Signup = () => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [registrationSuccess, setRegistrationSuccess] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    // Honeypot field - should remain empty
    website: '', 
  });

  const [errors, setErrors] = useState({
    name: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: ''
  });

  const [touched, setTouched] = useState({
    name: false,
    username: false,
    email: false,
    phone: false,
    password: false,
    confirmPassword: false,
  });

  // Calculate password strength
  const passwordStrength = useMemo(() => 
    calculatePasswordStrength(formData.password, formData.email, formData.name),
    [formData.password, formData.email, formData.name]
  );

  const validateField = useCallback((name: string, value: string) => {
    let error = '';

    switch (name) {
      case 'name':
        if (value.length < 2) error = 'Name must be at least 2 characters';
        else if (value.length > 100) error = 'Name is too long';
        break;
      case 'username':
        if (value.length < 3) error = 'Username must be at least 3 characters';
        else if (value.length > 50) error = 'Username is too long';
        else if (!/^[a-zA-Z0-9_-]+$/.test(value)) error = 'Only letters, numbers, underscore, hyphen';
        break;
      case 'email':
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) error = 'Please enter a valid email address';
        break;
      case 'phone':
        if (value && (!/^[\d\s\-\+\(\)]+$/.test(value) || value.replace(/\D/g, '').length < 10)) {
          error = 'Please enter a valid phone number';
        }
        break;
      case 'password':
        if (passwordStrength.errors.length > 0) {
          error = 'Password does not meet requirements';
        }
        break;
      case 'confirmPassword':
        if (value !== formData.password) error = 'Passwords do not match';
        break;
    }

    return error;
  }, [formData.password, passwordStrength.errors.length]);

  const validateForm = () => {
    const newErrors = {
      name: validateField('name', formData.name),
      username: validateField('username', formData.username),
      email: validateField('email', formData.email),
      phone: validateField('phone', formData.phone),
      password: validateField('password', formData.password),
      confirmPassword: validateField('confirmPassword', formData.confirmPassword),
    };

    setErrors(newErrors);
    return !Object.values(newErrors).some(error => error !== '');
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          username: formData.username,
          email: formData.email,
          password: formData.password,
          honeypot: formData.website, // Honeypot field
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle specific error cases
        if (data.passwordErrors) {
          setErrors(prev => ({ ...prev, password: data.passwordErrors[0] }));
        }
        setServerError(data.error || 'Registration failed. Please try again.');
        return;
      }

      // Success - show verification message
      setRegistrationSuccess(true);
      
      // Optional: Redirect after delay
      setTimeout(() => {
        router.push('/auth/signin?registered=true');
      }, 3000);

    } catch (error) {
      console.error('Signup error:', error);
      setServerError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    
    // Clear error when typing
    if (errors[name as keyof typeof errors]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
    setServerError('');
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    
    const error = validateField(name, value);
    setErrors(prev => ({ ...prev, [name]: error }));
  };

  // Success state
  if (registrationSuccess) {
    return (
      <section className="min-h-screen bg-gradient-to-br from-slate-50 to-purple-50 pt-20 flex items-center">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto bg-white rounded-2xl shadow-xl p-8 text-center"
          >
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Account Created!</h2>
            <p className="text-gray-600 mb-4">
              Please check your email to verify your account before signing in.
            </p>
            <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
              <Shield className="w-4 h-4" />
              <span>Redirecting to sign in...</span>
            </div>
          </motion.div>
        </div>
      </section>
    );
  }

  return (
    <>
      {/* Modern Sign Up Section */}
      <section className="min-h-screen bg-gradient-to-br from-slate-50 to-purple-50 pt-20 flex items-center">
        <div className="w-full px-4 sm:px-6 lg:px-8 2xl:px-12">
          <div className="max-w-md mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="bg-white rounded-2xl shadow-xl p-8"
            >
              {/* Header */}
              <div className="text-center mb-8">
                <div className="flex justify-center mb-6">
                  <Image
                    src="/logo-mistio.svg"
                    alt="Mistio"
                    width={90}
                    height={26}
                    className="h-15 w-auto"
                  />
                </div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Get Started</h1>
                <p className="text-gray-600">Create your secure account</p>
              </div>

              {/* Server Error Alert */}
              {serverError && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2"
                >
                  <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{serverError}</p>
                </motion.div>
              )}

              {/* Signup Form */}
              <form onSubmit={handleSignUp} className="space-y-4 mb-6">
                {/* Honeypot field - hidden from users, catches bots */}
                <input
                  type="text"
                  name="website"
                  value={formData.website}
                  onChange={handleInputChange}
                  tabIndex={-1}
                  autoComplete="off"
                  style={{ position: 'absolute', left: '-9999px', opacity: 0 }}
                  aria-hidden="true"
                />

                {/* Full Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Full Name</label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleInputChange}
                    onBlur={handleBlur}
                    maxLength={100}
                    className={`w-full px-4 py-3 border ${errors.name && touched.name ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                    placeholder="John Doe"
                  />
                  {errors.name && touched.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
                </div>

                {/* Username */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Username</label>
                  <input
                    type="text"
                    name="username"
                    required
                    value={formData.username}
                    onChange={handleInputChange}
                    onBlur={handleBlur}
                    maxLength={50}
                    className={`w-full px-4 py-3 border ${errors.username && touched.username ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                    placeholder="johndoe"
                  />
                  {errors.username && touched.username && <p className="mt-1 text-sm text-red-500">{errors.username}</p>}
                  <p className="mt-1 text-xs text-gray-500">Letters, numbers, underscore, hyphen only</p>
                </div>

                {/* Email */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Email Address</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={formData.email}
                    onChange={handleInputChange}
                    onBlur={handleBlur}
                    maxLength={254}
                    className={`w-full px-4 py-3 border ${errors.email && touched.email ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                    placeholder="your.email@example.com"
                  />
                  {errors.email && touched.email && <p className="mt-1 text-sm text-red-500">{errors.email}</p>}
                </div>

                {/* Phone (Optional) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone Number <span className="text-gray-400">(optional)</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    onBlur={handleBlur}
                    className={`w-full px-4 py-3 border ${errors.phone && touched.phone ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                    placeholder="+1 (555) 123-4567"
                  />
                  {errors.phone && touched.phone && <p className="mt-1 text-sm text-red-500">{errors.phone}</p>}
                </div>

                {/* Password with strength meter */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      required
                      value={formData.password}
                      onChange={handleInputChange}
                      onBlur={handleBlur}
                      maxLength={128}
                      className={`w-full px-4 py-3 pr-12 border ${errors.password && touched.password ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                      placeholder="Create a strong password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  
                  {/* Password Strength Meter */}
                  {formData.password && (
                    <div className="mt-2">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${(passwordStrength.score / 5) * 100}%` }}
                            className="h-full rounded-full transition-all duration-300"
                            style={{ backgroundColor: passwordStrength.color }}
                          />
                        </div>
                        <span className="text-xs font-medium" style={{ color: passwordStrength.color }}>
                          {passwordStrength.label}
                        </span>
                      </div>
                      
                      {/* Password Requirements */}
                      <div className="mt-2 space-y-1">
                        {['At least 12 characters', 'One uppercase letter', 'One lowercase letter', 'One number', 'One special character (!@#$%...)'].map((req) => {
                          const isMet = !passwordStrength.errors.includes(req);
                          return (
                            <div key={req} className="flex items-center gap-1.5 text-xs">
                              {isMet ? (
                                <Check className="w-3.5 h-3.5 text-green-500" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-gray-400" />
                              )}
                              <span className={isMet ? 'text-green-600' : 'text-gray-500'}>{req}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      name="confirmPassword"
                      required
                      value={formData.confirmPassword}
                      onChange={handleInputChange}
                      onBlur={handleBlur}
                      maxLength={128}
                      className={`w-full px-4 py-3 pr-12 border ${errors.confirmPassword && touched.confirmPassword ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors`}
                      placeholder="Re-enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.confirmPassword && touched.confirmPassword && (
                    <p className="mt-1 text-sm text-red-500">{errors.confirmPassword}</p>
                  )}
                  {formData.confirmPassword && formData.confirmPassword === formData.password && (
                    <p className="mt-1 text-sm text-green-600 flex items-center gap-1">
                      <Check className="w-4 h-4" /> Passwords match
                    </p>
                  )}
                </div>

                {/* Submit Button */}
                <motion.button
                  type="submit"
                  disabled={isLoading || passwordStrength.errors.length > 0}
                  whileHover={{ scale: isLoading ? 1 : 1.02 }}
                  whileTap={{ scale: isLoading ? 1 : 0.98 }}
                  className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Creating Account...</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-5 h-5" />
                      <span>Create Secure Account</span>
                    </>
                  )}
                </motion.button>

                {/* Security Note */}
                <div className="flex items-center justify-center gap-2 text-xs text-gray-500 mt-3">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Your data is encrypted and secure</span>
                </div>
              </form>

              {/* Footer */}
              <div className="mt-8 pt-6 border-t border-gray-200 text-center">
                <p className="text-sm text-gray-600">
                  Already have an account?{' '}
                  <Link href="/auth/signin" className="font-medium text-purple-600 hover:text-purple-500">
                    Sign in
                  </Link>
                </p>
              </div>
            </motion.div>

            {/* Additional Info */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
              className="mt-8 text-center"
            >
              <p className="text-sm text-gray-500">
                By creating an account, you agree to our{' '}
                <Link href="/terms" className="text-purple-600 hover:text-purple-500">Terms of Service</Link>
                {' '}and{' '}
                <Link href="/privacy" className="text-purple-600 hover:text-purple-500">Privacy Policy</Link>
              </p>
            </motion.div>
          </div>
        </div>
      </section>
    </>
  );
};

export default Signup;