"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

interface TransitionLoaderProps {
  message?: string;
  duration?: number;
  onComplete?: () => void;
}

export function TransitionLoader({
  message = "Setting up your workspace...",
  duration = 2000,
  onComplete
}: TransitionLoaderProps) {
  React.useEffect(() => {
    if (onComplete) {
      const timer = setTimeout(onComplete, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-sm">
      <div className="text-center space-y-4">
        <div className="flex justify-center">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
        </div>
        <h2 className="text-base font-medium text-foreground">
          {message}
        </h2>
      </div>
    </div>
  );
}