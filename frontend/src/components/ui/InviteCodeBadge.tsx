'use client';

import React, { useState } from 'react';
import { Copy, Check, Eye, EyeOff } from 'lucide-react';
import SlideToReveal from './SlideToReveal';

interface InviteCodeBadgeProps {
  text: string;
  theme: any;
}

export default function InviteCodeBadge({ text, theme }: InviteCodeBadgeProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy!', err);
    }
  };

  const toggleReveal = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRevealed(!isRevealed);
  };

  return (
    <div className="flex flex-col gap-1.5 w-fit">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-bold uppercase tracking-widest opacity-50 select-none">
          Invite Code
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:opacity-75 transition-opacity"
          title="Copy to clipboard"
        >
          {copied ? <Check size={10} className="text-secondary" /> : <Copy size={10} style={{ color: theme.primary }} />}
          <span className="text-[9px] font-extrabold uppercase tracking-tighter" style={{ color: theme.primary }}>
            {copied ? 'Copied' : 'Copy'}
          </span>
        </button>
      </div>

      <SlideToReveal text={text} theme={theme} />
    </div>
  );
}
