"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";

export default function ProfilePage() {
  return (
    <OnboardingWizard
      initialStep="name" // Start at name step if email is already verified
      userEmail="user@example.com"
      onComplete={() => {
        // Redirect to dashboard after profile setup
        window.location.href = "/dashboard";
      }}
    />
  );
}