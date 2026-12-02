"use client";

import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white shadow rounded-lg p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">Terms of Service</h1>
          
          <div className="prose prose-gray max-w-none">
            <p className="text-gray-600 mb-4">
              Last updated: December 2025
            </p>

            <h2 className="text-xl font-semibold text-gray-900 mt-6 mb-3">1. Acceptance of Terms</h2>
            <p className="text-gray-600 mb-4">
              By accessing and using this platform, you accept and agree to be bound by the terms 
              and provision of this agreement.
            </p>

            <h2 className="text-xl font-semibold text-gray-900 mt-6 mb-3">2. Use License</h2>
            <p className="text-gray-600 mb-4">
              Permission is granted to temporarily use this platform for personal, non-commercial 
              transitory viewing only.
            </p>

            <h2 className="text-xl font-semibold text-gray-900 mt-6 mb-3">3. Disclaimer</h2>
            <p className="text-gray-600 mb-4">
              The materials on this platform are provided on an &apos;as is&apos; basis. We make no 
              warranties, expressed or implied, and hereby disclaim and negate all other warranties.
            </p>

            <h2 className="text-xl font-semibold text-gray-900 mt-6 mb-3">4. Limitations</h2>
            <p className="text-gray-600 mb-4">
              In no event shall we or our suppliers be liable for any damages arising out of the 
              use or inability to use the materials on this platform.
            </p>

            <h2 className="text-xl font-semibold text-gray-900 mt-6 mb-3">5. Contact</h2>
            <p className="text-gray-600 mb-4">
              If you have any questions about these Terms, please contact us.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-gray-200">
            <Link href="/login" className="text-indigo-600 hover:text-indigo-500">
              ← Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
