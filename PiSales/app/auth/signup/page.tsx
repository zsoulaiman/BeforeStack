"use client";

import { useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function AuthSignupRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const callbackUrl = searchParams.get("callbackUrl") || searchParams.get("redirect") || "/";

    // If callbackUrl targets /platform, go to platform signup.
    if (callbackUrl.startsWith("/platform")) {
      const url = new URL("/signup", window.location.origin);
      url.searchParams.set("platform", "custom_platform");
      url.searchParams.set("redirect", callbackUrl);
      router.replace(url.pathname + url.search);
      return;
    }

    // Default to public Diana signup.
    const url = new URL("/diana/signup", window.location.origin);
    url.searchParams.set("redirect", callbackUrl);
    router.replace(url.pathname + url.search);
  }, [router, searchParams]);

  return null;
}

export default function AuthSignupRedirectPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <AuthSignupRedirect />
    </Suspense>
  );
}
