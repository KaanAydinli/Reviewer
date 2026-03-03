"use client";

import * as React from "react";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { User, Building, BookOpen, Camera, ArrowRight, Upload } from "lucide-react";

interface ProfileSetupStepProps {
  currentStep: "name" | "institution" | "research-area" | "profile-photo";
  formData?: {
    fullName: string;
    institution: string;
    researchArea: string;
    profilePhoto: File | null;
  };
  onNext: (data: any) => void;
  onDataUpdate?: (data: any) => void;
}

export function ProfileSetupStep({ currentStep, formData: initialFormData, onNext, onDataUpdate }: ProfileSetupStepProps) {
  const [formData, setFormData] = useState(() => ({
    fullName: initialFormData?.fullName || "",
    institution: initialFormData?.institution || "",
    researchArea: initialFormData?.researchArea || "",
    profilePhoto: initialFormData?.profilePhoto || null
  }));

  // Initialize form data once from initialFormData, but don't update on prop changes
  // to prevent resets during typing

  const [isAnimating, setIsAnimating] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Debounced effect to update parent data without causing rerenders during typing
  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (onDataUpdate) {
        onDataUpdate(formData);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [formData.fullName, formData.institution, formData.researchArea, formData.profilePhoto, onDataUpdate]);

  const handleInputChange = (field: string, value: string | File | null) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleNext = async (data?: any) => {
    if (isAnimating) return;

    setIsAnimating(true);

    // Ensure parent has the latest data before proceeding
    const finalData = { ...formData, ...data };
    if (onDataUpdate) {
      onDataUpdate(finalData);
    }

    // Add a small delay for smooth transitions
    await new Promise(resolve => setTimeout(resolve, 200));

    onNext(finalData);
    setIsAnimating(false);
  };

  const handleKeyPress = (e: React.KeyboardEvent, canProceed: boolean) => {
    if (e.key === "Enter" && canProceed) {
      handleNext();
    }
  };

  // Typeform-style step renderer
  const renderStep = () => {
    switch (currentStep) {
      case "name":
        return NameStep;
      case "institution":
        return InstitutionStep;
      case "research-area":
        return ResearchAreaStep;
      case "profile-photo":
        return ProfilePhotoStep;
      default:
        return null;
    }
  };

  // Name Step - Memoized to prevent recreation on every render
  const NameStep = React.useMemo(() => {
    const canProceed = formData.fullName.trim().length >= 2;

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="space-y-8"
      >
        {/* Icon */}
        <motion.div
          className="flex justify-center"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring" }}
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20">
            <User className="w-8 h-8 text-primary" />
          </div>
        </motion.div>

        {/* Question */}
        <motion.div
          className="text-center space-y-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-2xl font-semibold text-foreground">
            What should we call you?
          </h2>
          <p className="text-muted-foreground">
            This is how other researchers and collaborators will see you
          </p>
        </motion.div>

        {/* Input */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <input
            type="text"
            value={formData.fullName}
            onChange={(e) => handleInputChange("fullName", e.target.value)}
            onKeyPress={(e) => handleKeyPress(e, canProceed)}
            placeholder="Dr. Jane Smith"
            className="w-full px-6 py-4 text-lg rounded-2xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-center"
            autoFocus
          />
        </motion.div>

        {/* Continue Button */}
        <motion.button
          onClick={() => handleNext()}
          disabled={!canProceed || isAnimating}
          className={`w-full py-4 rounded-2xl font-semibold text-lg transition-all ${
            canProceed
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 hover:-translate-y-0.5"
              : "bg-secondary/50 text-muted-foreground cursor-not-allowed"
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          whileHover={canProceed ? { scale: 1.02 } : undefined}
          whileTap={canProceed ? { scale: 0.98 } : undefined}
        >
          <span className="flex items-center justify-center gap-2">
            Continue
            <ArrowRight className="w-5 h-5" />
          </span>
        </motion.button>

        {/* Hint */}
        <motion.p
          className="text-xs text-muted-foreground text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          Press Enter ↵ to continue
        </motion.p>
      </motion.div>
    );
  }, [formData.fullName, isAnimating]);

  // Institution Step - Memoized to prevent recreation on every render
  const InstitutionStep = React.useMemo(() => {
    const canProceed = formData.institution.trim().length >= 2;

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="space-y-8"
      >
        <motion.div
          className="flex justify-center"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring" }}
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20">
            <Building className="w-8 h-8 text-primary" />
          </div>
        </motion.div>

        <motion.div
          className="text-center space-y-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-2xl font-semibold text-foreground">
            Nice to meet you, {formData.fullName.split(" ")[0]}! 👋
          </h2>
          <p className="text-muted-foreground">
            Which institution are you with?
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <input
            type="text"
            value={formData.institution}
            onChange={(e) => handleInputChange("institution", e.target.value)}
            onKeyPress={(e) => handleKeyPress(e, canProceed)}
            placeholder="Stanford University"
            className="w-full px-6 py-4 text-lg rounded-2xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-center"
            autoFocus
          />
        </motion.div>

        <motion.button
          onClick={() => handleNext()}
          disabled={!canProceed || isAnimating}
          className={`w-full py-4 rounded-2xl font-semibold text-lg transition-all ${
            canProceed
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 hover:-translate-y-0.5"
              : "bg-secondary/50 text-muted-foreground cursor-not-allowed"
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          whileHover={canProceed ? { scale: 1.02 } : undefined}
          whileTap={canProceed ? { scale: 0.98 } : undefined}
        >
          <span className="flex items-center justify-center gap-2">
            Continue
            <ArrowRight className="w-5 h-5" />
          </span>
        </motion.button>

        <motion.p
          className="text-xs text-muted-foreground text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          Press Enter ↵ to continue
        </motion.p>
      </motion.div>
    );
  }, [formData.institution, formData.fullName, isAnimating]);

  // Research Area Step - Memoized to prevent recreation on every render
  const ResearchAreaStep = React.useMemo(() => {
    const canProceed = formData.researchArea.trim().length >= 2;

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="space-y-8"
      >
        <motion.div
          className="flex justify-center"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring" }}
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20">
            <BookOpen className="w-8 h-8 text-primary" />
          </div>
        </motion.div>

        <motion.div
          className="text-center space-y-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-2xl font-semibold text-foreground">
            What's your research focus?
          </h2>
          <p className="text-muted-foreground">
            Helps us match you with relevant papers and collaborators. You can update this anytime.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <textarea
            value={formData.researchArea}
            onChange={(e) => handleInputChange("researchArea", e.target.value)}
            placeholder="Machine Learning, Natural Language Processing, Computer Vision..."
            className="w-full px-6 py-4 text-lg rounded-2xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-center resize-none"
            rows={3}
            autoFocus
          />
        </motion.div>

        <motion.button
          onClick={() => handleNext()}
          disabled={!canProceed || isAnimating}
          className={`w-full py-4 rounded-2xl font-semibold text-lg transition-all ${
            canProceed
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 hover:-translate-y-0.5"
              : "bg-secondary/50 text-muted-foreground cursor-not-allowed"
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          whileHover={canProceed ? { scale: 1.02 } : undefined}
          whileTap={canProceed ? { scale: 0.98 } : undefined}
        >
          <span className="flex items-center justify-center gap-2">
            Continue
            <ArrowRight className="w-5 h-5" />
          </span>
        </motion.button>
      </motion.div>
    );
  }, [formData.researchArea, isAnimating]);

  // Profile Photo Step - Memoized to prevent recreation on every render
  const ProfilePhotoStep = React.useMemo(() => {
    const handleFileUpload = (file: File | null) => {
      handleInputChange("profilePhoto", file);
    };

    const handleDrag = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "dragenter" || e.type === "dragover") {
        setDragActive(true);
      } else if (e.type === "dragleave") {
        setDragActive(false);
      }
    };

    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileUpload(e.dataTransfer.files[0]);
      }
    };

    const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0]) {
        handleFileUpload(e.target.files[0]);
      }
    };

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="space-y-8"
      >
        <motion.div
          className="flex justify-center"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring" }}
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20">
            <Camera className="w-8 h-8 text-primary" />
          </div>
        </motion.div>

        <motion.div
          className="text-center space-y-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-2xl font-semibold text-foreground">
            Add a profile photo?
          </h2>
          <p className="text-muted-foreground">
            Help your collaborators recognize you 
          </p>
        </motion.div>

        {/* File Upload Area */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className={`relative border-2 border-dashed rounded-2xl p-8 transition-all ${
            dragActive
              ? "border-primary bg-primary/5"
              : formData.profilePhoto
              ? "border-primary/50 bg-primary/5"
              : "border-border hover:border-primary/50"
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input
            type="file"
            accept="image/*"
            onChange={handleFileInput}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            id="photo-upload"
          />

          <div className="text-center space-y-4">
            {formData.profilePhoto ? (
              <div className="space-y-3">
                <div className="w-20 h-20 mx-auto bg-primary/20 rounded-full flex items-center justify-center">
                  <Camera className="w-8 h-8 text-primary" />
                </div>
                <p className="text-foreground font-medium">
                  {formData.profilePhoto.name}
                </p>
                <p className="text-sm text-muted-foreground">
                  Click to change photo
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-20 h-20 mx-auto bg-secondary/50 rounded-full flex items-center justify-center">
                  <Upload className="w-8 h-8 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-foreground font-medium">
                    Drop your photo here
                  </p>
                  <p className="text-sm text-muted-foreground">
                    or click to browse files
                  </p>
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Action Buttons */}
        <div className="space-y-3">
          <motion.button
            onClick={() => handleNext()}
            className="w-full py-4 rounded-2xl bg-primary text-primary-foreground font-semibold text-lg shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 transition-all hover:-translate-y-0.5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <span className="flex items-center justify-center gap-2">
              {formData.profilePhoto ? "Continue with photo" : "Continue"}
              <ArrowRight className="w-5 h-5" />
            </span>
          </motion.button>

          {!formData.profilePhoto && (
            <motion.button
              onClick={() => handleNext()}
              className="w-full py-3 text-muted-foreground hover:text-foreground transition-colors font-medium"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
            >
              Skip for now
            </motion.button>
          )}
        </div>
      </motion.div>
    );
  }, [formData.profilePhoto, isAnimating, dragActive]);

  return renderStep();
}

export default ProfileSetupStep;