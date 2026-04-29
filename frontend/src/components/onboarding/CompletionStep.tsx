"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { CheckCircle, Sparkles, ArrowRight, Leaf } from "lucide-react";

interface CompletionStepProps {
  userData?: {
    fullName?: string;
    email?: string;
    university?: string;
    profilePhoto?: File | null;
    profilePhotoDataUrl?: string;
  };
  onComplete?: () => void;
}

export function CompletionStep({ userData, onComplete }: CompletionStepProps) {
  const firstName = userData?.fullName?.split(" ")[0] || "there";

  const handleContinue = async () => {
    try {
      const { updateProfile } = await import("@/lib/api");
      await updateProfile({
        display_name: userData?.fullName,
        university: userData?.university,
        photo_url: userData?.profilePhotoDataUrl || undefined,
      });
    } catch (err) {
      console.error("Failed to sync profile during onboarding:", err);
    }

    setTimeout(() => {
      if (userData?.fullName) {
        localStorage.setItem('user:displayName', userData.fullName);
      }
      if (userData?.university) {
        localStorage.setItem('user:university', userData.university);
      }
      if (userData?.email) {
        localStorage.setItem('user:email', userData.email);
      }
      if (userData?.profilePhotoDataUrl) {
        localStorage.setItem('user:photoUrl', userData.profilePhotoDataUrl);
      }

      if (onComplete) {
        onComplete();
      } else {
        window.location.href = "/dashboard";
      }
    }, 300);
  };

  return (
    <div className="text-center space-y-6 h-full flex flex-col justify-center">
      {/* Success Animation */}
      <motion.div
        className="flex justify-center"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
      >
        <div className="relative">
          {/* Main Success Icon */}
          <motion.div
            className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center border border-primary/30 shadow-lg shadow-primary/20"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.3, type: "spring", stiffness: 150 }}
          >
            <CheckCircle className="w-10 h-10 text-primary" />
          </motion.div>

          {/* Floating sparkles - fewer and smaller */}
          {[...Array(4)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 text-primary"
              style={{
                top: `${15 + Math.sin(i * 90 * Math.PI / 180) * 30}px`,
                left: `${30 + Math.cos(i * 90 * Math.PI / 180) * 30}px`,
              }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{
                scale: [0, 1, 0],
                opacity: [0, 1, 0],
                rotate: [0, 180, 360],
              }}
              transition={{
                duration: 2,
                delay: 0.5 + i * 0.1,
                repeat: Infinity,
                repeatDelay: 3,
              }}
            >
              <Sparkles className="w-full h-full" />
            </motion.div>
          ))}

          {/* Success pulse rings - reduced */}
          {[...Array(2)].map((_, i) => (
            <motion.div
              key={`ring-${i}`}
              className="absolute inset-0 rounded-3xl border-2 border-primary/30"
              initial={{ scale: 1, opacity: 0 }}
              animate={{
                scale: [1, 1.3, 1.8],
                opacity: [0, 0.6, 0],
              }}
              transition={{
                duration: 2,
                delay: 0.4 + i * 0.4,
                repeat: Infinity,
                repeatDelay: 3,
              }}
            />
          ))}
        </div>
      </motion.div>

      {/* Success Message - more compact */}
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
          Welcome, {firstName}! 🎉
        </h1>
        <p className="text-base text-muted-foreground max-w-sm mx-auto leading-relaxed">
          Your research workspace is ready! Start collaborating with AI-powered tools.
        </p>
      </motion.div>

      {/* Compact Profile Summary - only show if data exists */}
      {userData?.fullName && (
        <motion.div
          className="bg-secondary/30 backdrop-blur-sm rounded-xl p-4 border border-border/50 shadow-sm"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          <div className="text-xs text-muted-foreground mb-2 uppercase tracking-wide font-medium">
            Profile Complete
          </div>
          <div className="text-sm space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Name:</span>
              <span className="text-foreground font-medium">{userData.fullName}</span>
            </div>
            {userData.university && (
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">University:</span>
                <span className="text-foreground font-medium text-right max-w-[60%] truncate">{userData.university}</span>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Action Button - more compact */}
      <motion.div
        className="space-y-3 pt-2"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.0 }}
      >
        <motion.button
          onClick={handleContinue}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-primary/90 text-primary-foreground font-semibold shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 transition-all"
          whileHover={{ scale: 1.02, y: -1 }}
          whileTap={{ scale: 0.98 }}
        >
          <span className="flex items-center justify-center gap-2">
            <Leaf className="w-4 h-4" />
            Enter Dashboard
            <ArrowRight className="w-4 h-4" />
          </span>
        </motion.button>

        {/* Simplified Features Preview */}
        <motion.div
          className="flex justify-center space-x-6 pt-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
        >
          {[
            { label: "Create Labs", icon: "●" },
            { label: "AI Review", icon: "●" },
            { label: "Collaborate", icon: "●" }
          ].map((feature) => (
            <div key={feature.label} className="text-center">
              <div className="w-6 h-6 mx-auto bg-primary/20 rounded-full flex items-center justify-center mb-1">
                <div className="w-2 h-2 bg-primary rounded-full" />
              </div>
              <p className="text-xs text-muted-foreground">{feature.label}</p>
            </div>
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
}

export default CompletionStep;