"use client";
import { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

function OAuthSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    // Get user data from cookie
    const cookies = document.cookie.split(';').reduce((acc, cookie) => {
      const parts = cookie.trim().split('=');
      const key = parts[0];
      const value = parts.slice(1).join('=');
      if (key) acc[key] = value || '';
      return acc;
    }, {} as Record<string, string>);

    const userDataCookie = cookies['pisales_user'];
    if (userDataCookie) {
      try {
        const userData = JSON.parse(decodeURIComponent(userDataCookie));
        // Store in localStorage for AuthContext
        localStorage.setItem('user', JSON.stringify(userData));
        // Clear the temporary cookie
        document.cookie = 'pisales_user=; path=/; max-age=0';
      } catch (e) {
        console.error('Failed to parse user data:', e);
      }
    }

    // Redirect to the intended destination
    const redirectTo = searchParams.get('redirect') || '/diana';
    const isNewUser = searchParams.get('new_user') === 'true';
    
    // Small delay to ensure localStorage is set
    setTimeout(() => {
      if (isNewUser) {
        router.push(`${redirectTo}?welcome=true`);
      } else {
        router.push(redirectTo);
      }
    }, 500);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
        <p className="text-white text-lg font-medium">Signing you in...</p>
        <p className="text-gray-500 text-sm mt-2">You'll be redirected shortly</p>
      </div>
    </div>
  );
}

export default function OAuthSuccessPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin" />
      </div>
    }>
      <OAuthSuccessContent />
    </Suspense>
  );
}
