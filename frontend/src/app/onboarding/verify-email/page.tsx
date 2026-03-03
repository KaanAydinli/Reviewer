"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";
import { useSearchParams } from "next/navigation";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "user@example.com";

  return (
    <OnboardingWizard
      initialStep="email-verification"
      userEmail={email}
      onComplete={() => {
        // Redirect to dashboard or handle completion
        window.location.href = "/dashboard";
      }}
    />
  );
}