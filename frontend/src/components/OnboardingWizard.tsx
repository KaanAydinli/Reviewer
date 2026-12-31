'use client';

import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Leaf, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ProfileSetupStep } from './onboarding/ProfileSetupStep';
import { CompletionStep } from './onboarding/CompletionStep';

export type OnboardingStep =
  | 'name'
  | 'university'
  | 'profile-photo'
  | 'complete';

interface OnboardingWizardProps {
  initialStep?: OnboardingStep;
  userEmail?: string;
  onComplete?: () => void;
}

export function OnboardingWizard({
  initialStep = 'name',
  userEmail = 'm@example.com',
  onComplete,
}: OnboardingWizardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const steps: OnboardingStep[] = [
    'name',
    'university',
    'profile-photo',
    'complete',
  ];

  // Get current step from URL or fallback to initialStep
  const getCurrentStepFromURL = (): OnboardingStep => {
    const stepParam = searchParams.get('step');
    if (stepParam && steps.includes(stepParam as OnboardingStep)) {
      return stepParam as OnboardingStep;
    }
    return initialStep;
  };

  const [currentStep, setCurrentStep] = useState<OnboardingStep>(getCurrentStepFromURL());
  const [isTransitioning, setIsTransitioning] = useState(false);
  // Allow passing email via query param (used by AuthCard redirect)
  const emailFromParams = searchParams.get('email') || userEmail;
  const [userData, setUserData] = useState({
    email: emailFromParams,
    emailVerified: true, // skip verification flow by default
    fullName: '',
    university: '',
    profilePhoto: null as File | null,
    profilePhotoDataUrl: '' as string,
  });

  // Update URL when step changes
  const updateURLStep = useCallback(
    (step: OnboardingStep) => {
      const params = new URLSearchParams(searchParams);
      params.set('step', step);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  // Initialize URL parameter on mount
  useEffect(() => {
    const stepParam = searchParams.get('step');
    if (!stepParam) {
      updateURLStep(currentStep);
    }
  }, []); // Only run once on mount

  // Sync currentStep with URL when searchParams change (browser back/forward)
  useEffect(() => {
    const stepParam = searchParams.get('step');
    if (stepParam && steps.includes(stepParam as OnboardingStep)) {
      const urlStep = stepParam as OnboardingStep;
      if (urlStep !== currentStep) {
        setCurrentStep(urlStep);
      }
    }
  }, [searchParams]);

  const currentStepIndex = steps.indexOf(currentStep);
  const progress = ((currentStepIndex + 1) / steps.length) * 100;

  // Separate handler for updating user data without step transition
  const handleDataUpdate = useCallback((data: any) => {
    setUserData((prev) => ({ ...prev, ...data }));
  }, []);

  const handleNext = useCallback(
    async (stepData?: any) => {
      if (isTransitioning) return;

      setIsTransitioning(true);

      // Update user data with step data
      if (stepData) {
        setUserData((prev) => ({ ...prev, ...stepData }));
      }

      const nextIndex = currentStepIndex + 1;
      if (nextIndex < steps.length) {
        const nextStep = steps[nextIndex];
        setCurrentStep(nextStep);
        updateURLStep(nextStep);
      } else if (onComplete) {
        onComplete();
      }

      setIsTransitioning(false);
    },
    [isTransitioning, currentStepIndex, steps, onComplete, updateURLStep],
  );

  const handleBack = useCallback(() => {
    if (isTransitioning || currentStepIndex <= 0) return;

    const prevIndex = currentStepIndex - 1;
    const prevStep = steps[prevIndex];

    // Update both state and URL immediately
    setCurrentStep(prevStep);
    updateURLStep(prevStep);
  }, [isTransitioning, currentStepIndex, steps, updateURLStep]);

  const canGoBack = currentStepIndex > 0 && currentStep !== 'complete';

  const renderStepContent = () => {
    switch (currentStep) {
      case 'name':
      case 'university':
      case 'profile-photo':
        return (
          <ProfileSetupStep
            currentStep={currentStep}
            formData={userData}
            onNext={handleNext}
            onDataUpdate={handleDataUpdate}
          />
        );
      case 'complete':
        return <CompletionStep userData={userData} onComplete={onComplete} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative bg-background overflow-hidden">
      {/* Simplified Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/60 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                <Leaf className="w-4 h-4 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight text-foreground">Overleaf AI</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative bg-background">
        {/* Progress Bar */}
        <div className="w-full max-w-md mb-6 relative z-10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-muted-foreground">
              Step {currentStepIndex + 1} of {steps.length}
            </span>
          </div>

          <div className="relative h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <motion.div
              className="absolute top-0 left-0 bg-primary h-full rounded-full"
              initial={{ width: '0%' }}
              animate={{
                width:
                  steps.length > 1
                    ? `${(currentStepIndex / (steps.length - 1)) * 100}%`
                    : currentStepIndex > 0
                      ? '100%'
                      : '0%',
              }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            />
          </div>

          <div className="relative flex justify-between mt-3">
            {steps.map((step, index) => (
              <div
                key={step}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  index <= currentStepIndex
                    ? 'bg-primary'
                    : 'bg-border'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Main Card Container */}
        <div className="bg-card w-full max-w-md mx-auto rounded-2xl p-6 sm:p-8 relative border border-border shadow-sm min-h-[480px] flex flex-col justify-between">
          <div className="relative z-10 flex flex-col h-full justify-between">
            {/* Step Content */}
            <div className="flex-1 flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="flex flex-col h-full justify-center"
                >
                  {renderStepContent()}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between mt-8">
              {canGoBack ? (
                <button
                  onClick={handleBack}
                  className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="text-sm font-medium">Back</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-1 sm:hidden">
                {steps.slice(0, -1).map((_, index) => (
                  <div
                    key={index}
                    className={`w-1.5 h-1.5 rounded-full transition-colors ${
                      index <= currentStepIndex ? 'bg-primary' : 'bg-border'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground mt-6 text-center max-w-md">
          Setting up your research workspace
        </p>
      </div>
    </div>
  );
}
