'use client';

import React, { useState, useEffect } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { ChevronRight, Eye, Lock } from 'lucide-react';

interface SlideToRevealProps {
  text: string;
  theme: any;
  onReveal?: () => void;
}

export default function SlideToReveal({ text, theme, onReveal }: SlideToRevealProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const x = useMotionValue(0);
  
  // The track is roughly 160px wide, handle is 40px. 
  // We want to trigger reveal at around 120px.
  const containerWidth = 160;
  const handleSize = 40;
  const revealThreshold = containerWidth - handleSize - 10;

  const opacity = useTransform(x, [0, revealThreshold], [1, 0]);
  const textOpacity = useTransform(x, [0, revealThreshold / 2], [1, 0]);

  const handleDragEnd = () => {
    if (x.get() >= revealThreshold - 10) {
      setIsRevealed(true);
      onReveal?.();
      // Snap to end
      animate(x, revealThreshold, { type: 'spring', stiffness: 300, damping: 30 });
    } else {
      // Snap back
      animate(x, 0, { type: 'spring', stiffness: 300, damping: 30 });
    }
  };

  if (isRevealed) {
    return (
      <div 
        className="flex items-center justify-between gap-3 rounded-xl border px-3 py-1.5 transition-all shadow-inner bg-opacity-10 min-w-[160px]"
        style={{ 
          borderColor: theme.primary, 
          backgroundColor: `${theme.primary}10`,
        }}
      >
        <span className="font-mono text-sm font-bold tracking-wider" style={{ color: theme.primary }}>
          {text}
        </span>
        <button 
          onClick={() => {
            setIsRevealed(false);
            animate(x, 0);
          }}
          className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <Lock size={14} style={{ color: theme.primary }} className="opacity-60" />
        </button>
      </div>
    );
  }

  return (
    <div 
      className="relative h-10 rounded-xl border overflow-hidden select-none bg-neutral-100 dark:bg-neutral-800/50"
      style={{ width: containerWidth, borderColor: theme.border }}
    >
      {/* Track Background Text */}
      <motion.div 
        style={{ opacity: textOpacity }}
        className="absolute inset-0 flex items-center justify-center pl-8 pr-2"
      >
        <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
          Slide to show
        </span>
      </motion.div>

      {/* The Slider Handle */}
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: revealThreshold }}
        dragElastic={0.05}
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        style={{ x, width: handleSize }}
        className="absolute top-1 left-1 bottom-1 rounded-lg flex items-center justify-center cursor-grab active:cursor-grabbing z-20 shadow-sm"
      >
        <div 
            className="w-full h-full rounded-lg flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
            style={{ backgroundColor: theme.primary }}
        >
            <ChevronRight size={18} className="text-white" />
        </div>
      </motion.div>
      
      {/* Progress Track */}
      <motion.div 
        className="absolute top-0 left-0 bottom-0 z-10 pointer-events-none"
        style={{ 
            width: x, 
            backgroundColor: `${theme.primary}20`,
            borderRight: `1px solid ${theme.primary}40`
        }}
      />
    </div>
  );
}
