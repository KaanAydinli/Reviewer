'use client';

import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Leaf, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import { EmailVerificationStep } from './onboarding/EmailVerificationStep';
import { ProfileSetupStep } from './onboarding/ProfileSetupStep';
import { CompletionStep } from './onboarding/CompletionStep';

export type OnboardingStep =
  | 'email-verification'
  | 'name'
  | 'institution'
  | 'research-area'
  | 'profile-photo'
  | 'complete';

interface OnboardingWizardProps {
  initialStep?: OnboardingStep;
  userEmail?: string;
  onComplete?: () => void;
}

export function OnboardingWizard({
  initialStep = 'email-verification',
  userEmail = 'm@example.com',
  onComplete,
}: OnboardingWizardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const steps: OnboardingStep[] = [
    'email-verification',
    'name',
    'institution',
    'research-area',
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
  const [userData, setUserData] = useState({
    email: userEmail,
    emailVerified: false,
    fullName: '',
    institution: '',
    researchArea: '',
    profilePhoto: null as File | null,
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

  // Remove the separate initialization effect since it's handled above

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
      case 'email-verification':
        return <EmailVerificationStep email={userData.email} onNext={handleNext} />;
      case 'name':
      case 'institution':
      case 'research-area':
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
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative">
        {/* Background Elements - Matching landing page aesthetic */}
        <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/15 rounded-full blur-[120px] mix-blend-screen opacity-40"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-accent/15 rounded-full blur-[150px] mix-blend-screen opacity-40"></div>

          {/* Subtle background leaf */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.02] dark:opacity-[0.008]">
            <Leaf className="w-[600px] h-[600px] text-foreground" strokeWidth={0.5} />
          </div>
        </div>

        {/* Progress Bar */}
        <motion.div
          className="w-full max-w-md mb-8 relative z-10"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-muted-foreground">
              Step {currentStepIndex + 1} of {steps.length}
            </span>
          </div>

          {/* Progress Bar with enhanced styling */}
          <div className="relative">
            {/* Background track with gradient */}
            <div className="w-full bg-gradient-to-r from-secondary/40 via-secondary/60 to-secondary/40 rounded-full h-2 backdrop-blur-sm border border-border/30 shadow-inner" />

            {/* Enhanced progress fill */}
            <motion.div
              className="absolute top-0 left-0 bg-gradient-to-r from-primary via-primary to-primary/90 h-full rounded-full shadow-lg shadow-primary/20"
              initial={{ width: '0%' }}
              animate={{
                width:
                  steps.length > 1
                    ? `${(currentStepIndex / (steps.length - 1)) * 100}%`
                    : currentStepIndex > 0
                      ? '100%'
                      : '0%',
              }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />

            {/* Subtle shimmer effect */}
            <motion.div
              className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 overflow-hidden"
              animate={{
                opacity: currentStepIndex > 0 ? [0, 0.6, 0] : 0,
                x: ['-100%', '100%'],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                repeatDelay: 3,
                ease: 'easeInOut',
              }}
              style={{
                width:
                  steps.length > 1
                    ? `${(currentStepIndex / (steps.length - 1)) * 100}%`
                    : currentStepIndex > 0
                      ? '100%'
                      : '0%',
              }}
            />
          </div>

          {/* Enhanced Step Dots */}
          <div className="relative flex justify-between mt-4">
            {steps.map((step, index) => (
              <motion.div
                key={step}
                className={`w-3 h-3 rounded-full transition-all duration-300 relative ring-1 ${
                  index <= currentStepIndex
                    ? 'bg-gradient-to-br from-primary via-primary to-primary/90 shadow-lg shadow-primary/30 ring-primary/20'
                    : 'bg-gradient-to-br from-secondary/80 to-secondary border-2 border-border/50 ring-border/20'
                }`}
                initial={{ scale: 0 }}
                animate={{
                  scale: index <= currentStepIndex ? [1, 1.2, 1] : 1,
                }}
                transition={{
                  delay: index * 0.1,
                  scale: {
                    duration: 0.4,
                    ease: 'easeOut',
                  },
                }}
              >
                {/* Inner glow for active dots */}
                {index <= currentStepIndex && (
                  <motion.div
                    className="absolute inset-0 rounded-full bg-gradient-to-br from-white/30 to-transparent"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 1, 0] }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                )}
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Main Card Container */}
        <motion.div
          className="glass-card w-full max-w-md mx-auto rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-2xl shadow-black/10 dark:shadow-black/40 border-[1.5px] border-border/60 backdrop-blur-2xl h-[75vh]"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        >
          {/* Enhanced premium glow effects */}
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/60 to-transparent opacity-80 shadow-sm" />
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-radial from-primary/15 via-primary/5 to-transparent rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-gradient-radial from-accent/12 via-accent/3 to-transparent rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 flex flex-col h-full justify-between">
            {/* Enhanced Brand Icon */}
            <motion.div
              className="flex justify-center mb-8"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            ></motion.div>

            {/* Step Content */}
            <div className="flex-1 flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="flex flex-col h-full justify-center"
                >
                  {renderStepContent()}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Enhanced Navigation */}
            <motion.div className="flex items-center justify-between mt-8">
              {canGoBack ? (
                <motion.button
                  onClick={handleBack}
                  className="flex items-center gap-2 px-4 py-2 text-muted-foreground hover:text-foreground transition-all duration-200 rounded-xl hover:bg-gradient-to-br hover:from-secondary/50 hover:to-secondary/70 hover:shadow-sm border border-transparent hover:border-border/30"
                  whileHover={{ x: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="text-sm font-medium">Back</span>
                </motion.button>
              ) : (
                <div /> // Spacer
              )}

              {/* Enhanced Progress indicator on mobile */}
              <div className="flex items-center gap-1 sm:hidden">
                {steps.slice(0, -1).map((_, index) => (
                  <div
                    key={index}
                    className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                      index <= currentStepIndex
                        ? 'bg-gradient-to-br from-primary to-primary/80 shadow-sm'
                        : 'bg-secondary/60 border border-border/50'
                    }`}
                  />
                ))}
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* Subtle hint text */}
        <motion.p
          className="text-xs text-muted-foreground mt-6 text-center max-w-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
        >
          Setting up your research workspace with AI-powered collaboration tools
        </motion.p>
      </div>
    </div>
  );
}
