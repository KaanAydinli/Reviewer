"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";

export default function OnboardingPage() {
  return (
    <OnboardingWizard
      initialStep="email-verification"
      onComplete={() => {
        // Redirect to dashboard after completion
        window.location.href = "/dashboard";
      }}
    />
  );
}