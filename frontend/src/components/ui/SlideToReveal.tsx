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
          }}
          className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <Lock size={14} style={{ color: theme.primary }} className="opacity-60" />
        </button>
      </div>
    );
  }

  return (
    <button 
      onClick={() => {
        setIsRevealed(true);
        onReveal?.();
      }}
      className="flex items-center justify-center h-10 rounded-xl border overflow-hidden select-none bg-neutral-100 dark:bg-neutral-800/50 hover:bg-neutral-200 dark:hover:bg-neutral-700/50 transition-colors w-full min-w-[160px] group"
      style={{ borderColor: theme.border }}
    >
      <div className="flex items-center gap-2">
        <Eye size={16} className="text-neutral-500 group-hover:text-neutral-700 dark:group-hover:text-neutral-300 transition-colors" />
        <span className="text-xs font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-700 dark:group-hover:text-neutral-300 transition-colors">
          Click to reveal
        </span>
      </div>
    </button>
  );
}
