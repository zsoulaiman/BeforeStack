"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, XCircle, Loader2, Mail, ArrowRight, MailCheck } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "error" | "expired" | "already_verified" | "pending">("loading");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  useEffect(() => {
    const token = searchParams.get("token");
    const emailParam = searchParams.get("email");
    const code = searchParams.get("code");
    const pending = searchParams.get("pending");

    if (emailParam) {
      setEmail(emailParam);
    }

    // If pending=true, user just signed up and needs to check their email
    if (pending === "true" && emailParam) {
      setStatus("pending");
      setMessage(`We've sent a verification email to ${emailParam}. Please check your inbox and click the verification link to complete your registration.`);
      return;
    }

    // If we have a token or code, verify it
    if (token || code) {
      verifyEmail(token || code);
    } else if (emailParam) {
      // If we only have email (user needs to enter code manually or was redirected here)
      setStatus("error");
      setMessage("Please check your email for the verification link or code.");
    } else {
      setStatus("error");
      setMessage("Invalid verification link. Please check your email for the correct link.");
    }
  }, [searchParams]);

  const verifyEmail = async (token: string | null) => {
    if (!token) {
      setStatus("error");
      setMessage("Invalid verification link.");
      return;
    }

    try {
      const response = await fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`);
      const data = await response.json();

      if (response.ok) {
        if (data.alreadyVerified) {
          setStatus("already_verified");
          setMessage("Your email is already verified. You can log in now.");
        } else {
          setStatus("success");
          setMessage("Your email has been verified successfully!");
        }
      } else {
        if (data.error?.includes("expired")) {
          setStatus("expired");
          setMessage("This verification link has expired. Please request a new one.");
        } else {
          setStatus("error");
          setMessage(data.error || "Verification failed. Please try again.");
        }
      }
    } catch (error) {
      setStatus("error");
      setMessage("An error occurred during verification. Please try again.");
    }
  };

  const handleResendEmail = async () => {
    if (!email || resendLoading) return;

    setResendLoading(true);
    setResendSuccess(false);

    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (response.ok) {
        setResendSuccess(true);
      }
    } catch (error) {
      console.error("Failed to resend verification email:", error);
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full"
      >
        <div className="bg-[#141414] border border-gray-800 rounded-2xl p-8 text-center">
          {/* Logo */}
          <Link href="/" className="inline-block mb-8">
            <h1 className="text-2xl font-bold text-[#F97316]">PiSales</h1>
          </Link>

          {/* Status Icon */}
          <div className="mb-6">
            {status === "loading" && (
              <div className="w-16 h-16 mx-auto bg-blue-500/10 rounded-full flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
              </div>
            )}
            {status === "pending" && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-16 h-16 mx-auto bg-orange-500/10 rounded-full flex items-center justify-center"
              >
                <MailCheck className="w-8 h-8 text-orange-500" />
              </motion.div>
            )}
            {(status === "success" || status === "already_verified") && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-16 h-16 mx-auto bg-green-500/10 rounded-full flex items-center justify-center"
              >
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              </motion.div>
            )}
            {(status === "error" || status === "expired") && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-16 h-16 mx-auto bg-red-500/10 rounded-full flex items-center justify-center"
              >
                <XCircle className="w-8 h-8 text-red-500" />
              </motion.div>
            )}
          </div>

          {/* Title */}
          <h2 className="text-2xl font-bold text-white mb-3">
            {status === "loading" && "Verifying Your Email..."}
            {status === "pending" && "Check Your Email"}
            {status === "success" && "Email Verified!"}
            {status === "already_verified" && "Already Verified"}
            {status === "error" && "Verification Failed"}
            {status === "expired" && "Link Expired"}
          </h2>

          {/* Message */}
          <p className="text-gray-400 mb-6">{message}</p>

          {/* Actions */}
          {(status === "success" || status === "already_verified") && (
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all"
            >
              Continue to Login
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}

          {status === "pending" && (
            <div className="space-y-4">
              <div className="bg-[#1a1a1a] border border-gray-700 rounded-lg p-4">
                <p className="text-sm text-gray-400 mb-2">Didn't receive the email?</p>
                <ul className="text-xs text-gray-500 text-left space-y-1 mb-3">
                  <li>• Check your spam or junk folder</li>
                  <li>• Make sure {email} is correct</li>
                  <li>• Wait a few minutes and try again</li>
                </ul>
              </div>
              
              <button
                onClick={handleResendEmail}
                disabled={resendLoading || resendSuccess}
                className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 bg-[#1a1a1a] border border-gray-700 text-white font-semibold rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resendLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : resendSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Email Sent!
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    Resend Verification Email
                  </>
                )}
              </button>

              {resendSuccess && (
                <p className="text-sm text-green-400">
                  A new verification email has been sent!
                </p>
              )}

              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 text-gray-400 hover:text-white transition-all"
              >
                Back to Login
              </Link>
            </div>
          )}

          {(status === "error" || status === "expired") && email && (
            <div className="space-y-4">
              <button
                onClick={handleResendEmail}
                disabled={resendLoading || resendSuccess}
                className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resendLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : resendSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Email Sent!
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    Resend Verification Email
                  </>
                )}
              </button>

              {resendSuccess && (
                <p className="text-sm text-green-400">
                  A new verification email has been sent to {email}
                </p>
              )}

              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 bg-[#1a1a1a] border border-gray-700 text-white font-semibold rounded-lg hover:bg-[#222] hover:border-gray-600 transition-all"
              >
                Back to Login
              </Link>
            </div>
          )}

          {status === "error" && !email && (
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 w-full px-6 py-3 bg-[#F97316] text-white font-semibold rounded-lg hover:bg-[#EA580C] transition-all"
            >
              Sign Up Again
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-gray-500 text-sm mt-6">
          Having trouble?{" "}
          <a href="mailto:info@psales.me" className="text-[#F97316] hover:underline">
            Contact Support
          </a>
        </p>
      </motion.div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-[#F97316] animate-spin" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
