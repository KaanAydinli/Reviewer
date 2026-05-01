"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/lib/api";
import { isOnboardingIncomplete } from "@/lib/onboarding";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function checkSecurity() {
      // 1. Verify token strictly invisibly from HTTPOnly memory directly to the backend
      const user = await getCurrentUser();

      if (!user) {
        router.replace("/"); // Unauthenticated, block access
        return;
      }

      if (isOnboardingIncomplete(user)) {
        router.replace("/onboarding");
        return;
      }

      setIsAuthenticated(true);
    }

    checkSecurity();
  }, [router]);

  // Optionally show a subtle loading spinner while the backend verification happens
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  // Once safely authenticated, render the dashboard!
  return <>{children}</>;
}
