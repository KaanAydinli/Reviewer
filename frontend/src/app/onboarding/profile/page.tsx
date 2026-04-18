"use client";

import { OnboardingWizard } from "@/components/OnboardingWizard";
import { useRouter } from "next/navigation";
import { Suspense } from "react";

function ProfilePageContent() {
  const router = useRouter();

  return (
    <OnboardingWizard
      initialStep="name" // Start at name step if email is already verified
      userEmail="user@example.com"
      onComplete={() => {
        router.push("/dashboard");
      }}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <ProfilePageContent />
    </Suspense>
  );
}
