'use client';

import React, { useState } from 'react';
import { Copy, Check, Eye, EyeOff, Link as LinkIcon } from 'lucide-react';
import SlideToReveal from './SlideToReveal';

interface InviteCodeBadgeProps {
  text: string;
  theme: any;
}

export default function InviteCodeBadge({ text, theme }: InviteCodeBadgeProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const copyToClipboard = async (value: string) => {
    await navigator.clipboard.writeText(value);
  };

  const handleCopyCode = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await copyToClipboard(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch (err) {
      console.error('Failed to copy!', err);
    }
  };

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      await copyToClipboard(`${origin}/?lab_code=${encodeURIComponent(text)}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      console.error('Failed to copy link!', err);
    }
  };

  const toggleReveal = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRevealed(!isRevealed);
  };

  return (
    <div className="flex flex-col gap-1.5 w-fit">
      <div className="flex items-center justify-between gap-3 px-1">
        <span className="text-[10px] font-bold uppercase tracking-widest opacity-50 select-none">
          Invite Code
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1 hover:opacity-75 transition-opacity"
            title="Copy code to clipboard"
          >
            {copiedCode ? <Check size={10} className="text-secondary" /> : <Copy size={10} style={{ color: theme.primary }} />}
            <span className="text-[9px] font-extrabold uppercase tracking-tighter" style={{ color: theme.primary }}>
              {copiedCode ? 'Copied' : 'Copy Code'}
            </span>
          </button>
          <span className="text-[9px] opacity-30 select-none" style={{ color: theme.primary }}>•</span>
          <button
            onClick={handleCopyLink}
            className="flex items-center gap-1 hover:opacity-75 transition-opacity"
            title="Copy invite link to clipboard"
          >
            {copiedLink ? <Check size={10} className="text-secondary" /> : <LinkIcon size={10} style={{ color: theme.primary }} />}
            <span className="text-[9px] font-extrabold uppercase tracking-tighter" style={{ color: theme.primary }}>
              {copiedLink ? 'Copied' : 'Copy Link'}
            </span>
          </button>
        </div>
      </div>

      <SlideToReveal text={text} theme={theme} />
    </div>
  );
}
