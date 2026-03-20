"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/lib/api";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function checkSecurity() {
      // 1. Immediately block if no token exists in LocalStorage
      const token = localStorage.getItem("token");
      if (!token) {
        router.replace("/");
        return;
      }
      
      // 2. Validate token heavily against the FastAPI backend
      const user = await getCurrentUser();
      
      if (user) {
        setIsAuthenticated(true);
      } else {
        router.replace("/"); // Invalid token, kick them back to login
      }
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
