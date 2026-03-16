'use client';

import { Suspense } from 'react';
import { OnboardingWizard } from "@/components/OnboardingWizard";

function OnboardingContent() {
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

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <OnboardingContent />
    </Suspense>
  );
}