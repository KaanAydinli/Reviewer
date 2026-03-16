"use client";

import { Suspense } from 'react';
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { useSearchParams } from "next/navigation";

function VerifyEmailContent() {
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

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}