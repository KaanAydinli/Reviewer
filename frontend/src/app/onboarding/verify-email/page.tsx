"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "user@example.com";

  return (
    <OnboardingWizard
      initialStep="email-verification"
      userEmail={email}
      onComplete={() => {
        router.push("/dashboard");
      }}
    />
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
