'use client';

import { Suspense } from 'react';
import { OnboardingWizard } from "@/components/OnboardingWizard";

function ProfileContent() {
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

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <ProfileContent />
    </Suspense>
  );
}