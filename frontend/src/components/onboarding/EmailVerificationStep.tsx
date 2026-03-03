"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, Check, RefreshCw, Leaf } from "lucide-react";

interface EmailVerificationStepProps {
  email?: string;
  onNext: (data?: any) => void;
}

export function EmailVerificationStep({ email = "m@example.com", onNext }: EmailVerificationStepProps) {
  const [isVerified, setIsVerified] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);

  // Auto-simulate verification for demo purposes
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVerified(true);
      // Auto-advance after verification
      setTimeout(() => onNext({ emailVerified: true }), 1500);
    }, 3000); // 3 seconds for demo

    return () => clearTimeout(timer);
  }, [onNext]);

  // Resend cooldown timer
  useEffect(() => {
    if (timeRemaining > 0) {
      const timer = setTimeout(() => {
        setTimeRemaining(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [timeRemaining]);

  const handleResend = async () => {
    if (isResending || timeRemaining > 0) return;

    setIsResending(true);
    setTimeRemaining(60); // 60 second cooldown

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));

    setIsResending(false);
  };

  const handleManualContinue = () => {
    onNext({ emailVerified: true });
  };

  return (
    <div className="flex flex-col items-center text-center h-full">
      {/* Email Icon with Animation */}
      <motion.div
        className="relative mb-8"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
      >
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20 shadow-lg shadow-primary/10">
          <AnimatePresence mode="wait">
            {!isVerified ? (
              <motion.div
                key="mail-icon"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.3 }}
              >
                <Mail className="w-10 h-10 text-primary" />
              </motion.div>
            ) : (
              <motion.div
                key="check-icon"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1, type: "spring", stiffness: 300 }}
              >
                <Check className="w-10 h-10 text-primary" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Verification Success Ring */}
        {isVerified && (
          <motion.div
            className="absolute inset-0 rounded-2xl border-2 border-primary"
            initial={{ scale: 1, opacity: 0 }}
            animate={{ scale: 1.1, opacity: 0 }}
            transition={{ duration: 0.6, repeat: 2 }}
          />
        )}
      </motion.div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {!isVerified ? (
          <motion.div
            key="verification-pending"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            <div>
              <h2 className="text-2xl font-semibold text-foreground mb-3">
                Check your email
              </h2>
              <p className="text-muted-foreground leading-relaxed">
                We've sent a verification link to
              </p>
              <p className="font-medium text-foreground mt-1">
                {email}
              </p>
            </div>

            {/* Loading Animation */}
            <div className="flex items-center justify-center space-x-2 py-4">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="w-5 h-5 text-primary"
              >
                <Leaf className="w-full h-full" />
              </motion.div>
              <span className="text-sm text-muted-foreground">
                Waiting for verification...
              </span>
            </div>

            {/* Resend Button */}
            <div className="pt-4">
              <p className="text-sm text-muted-foreground mb-3">
                Didn't receive it?
              </p>
              <motion.button
                onClick={handleResend}
                disabled={isResending || timeRemaining > 0}
                className={`inline-flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-medium transition-all ${
                  isResending || timeRemaining > 0
                    ? "bg-secondary/50 text-muted-foreground cursor-not-allowed"
                    : "bg-secondary hover:bg-secondary/80 text-foreground hover:-translate-y-0.5 shadow-sm hover:shadow-md"
                }`}
                whileHover={!(isResending || timeRemaining > 0) ? { scale: 1.02 } : undefined}
                whileTap={!(isResending || timeRemaining > 0) ? { scale: 0.98 } : undefined}
              >
                {isResending ? (
                  <>
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </motion.div>
                    Sending...
                  </>
                ) : timeRemaining > 0 ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Resend in {timeRemaining}s
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Resend email
                  </>
                )}
              </motion.button>
            </div>

            {/* Manual Continue (for demo) */}
            <div className="pt-4 border-t border-border/50">
              <motion.button
                onClick={handleManualContinue}
                className="text-sm text-primary hover:text-primary/80 font-medium transition-colors"
                whileHover={{ scale: 1.02 }}
              >
                Skip verification (Demo)
              </motion.button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="verification-success"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, type: "spring", stiffness: 200 }}
            className="space-y-6"
          >
            <div>
              <h2 className="text-2xl font-semibold text-foreground mb-3">
                Email verified! 
              </h2>
              <p className="text-muted-foreground">
                Great! Your email has been successfully verified.
                Let's set up your profile.
              </p>
            </div>

            {/* Success indicators */}
            <div className="flex items-center justify-center gap-2 py-4">
              <motion.div
                className="w-2 h-2 rounded-full bg-primary"
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.2, 1] }}
                transition={{ duration: 0.6, delay: 0.1 }}
              />
              <motion.div
                className="w-2 h-2 rounded-full bg-primary"
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.2, 1] }}
                transition={{ duration: 0.6, delay: 0.2 }}
              />
              <motion.div
                className="w-2 h-2 rounded-full bg-primary"
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.2, 1] }}
                transition={{ duration: 0.6, delay: 0.3 }}
              />
            </div>

            <div className="text-sm text-muted-foreground">
              Redirecting to profile setup...
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Import this in the main onboarding wizard
export default EmailVerificationStep;