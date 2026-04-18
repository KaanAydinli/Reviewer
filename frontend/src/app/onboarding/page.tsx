"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";
import { useRouter } from "next/navigation";
import { Suspense } from "react";

function OnboardingPageContent() {
  const router = useRouter();

  return (
    <OnboardingWizard
      initialStep="email-verification"
      onComplete={() => {
        router.push("/dashboard");
      }}
    />
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingPageContent />
    </Suspense>
  );
}
