"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/lib/api";
import { isOnboardingIncomplete } from "@/lib/onboarding";

// Mounted on the public landing page. If the visitor is already
// authenticated but hasn't finished onboarding, push them straight back
// into the wizard so they can't escape via the browser back button.
export function OnboardingRedirect() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const user = await getCurrentUser();
      if (cancelled) return;
      if (user && isOnboardingIncomplete(user)) {
        router.replace("/onboarding");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return null;
}
