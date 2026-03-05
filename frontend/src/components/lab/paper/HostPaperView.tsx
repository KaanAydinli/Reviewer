'use client';

import { useState } from 'react';
import { ExternalLink, UserPlus, X, CheckCircle } from 'lucide-react';

const Divider = () => <div className="border-t border-border/60 my-4" />;

type Reviewer = {
  name: string;
  avatar: string;
};

type HostPaperViewProps = {
  overleafUrl: string;
  status: 'draft' | 'reviewing' | 'published';
  reviewers: Reviewer[];
};

const statusConfig = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
};

export function HostPaperView({
  overleafUrl,
  status,
  reviewers: initialReviewers,
}: HostPaperViewProps) {
  const [reviewers, setReviewers] = useState<Reviewer[]>(initialReviewers);
  const [showAssign, setShowAssign] = useState(false);
  const [newReviewer, setNewReviewer] = useState('');
  const [flash, setFlash] = useState(false);

  const handleAssign = () => {
    if (!newReviewer.trim()) return;
    const initials = newReviewer
      .trim()
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
    setReviewers((prev) => [...prev, { name: newReviewer.trim(), avatar: initials }]);
    setNewReviewer('');
    setShowAssign(false);
    setFlash(true);
    setTimeout(() => setFlash(false), 2000);
  };

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Host View
      </span>

      <div className="flex flex-col gap-1">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Status
        </span>
        <span
          className={`capitalize text-xs font-semibold px-3 py-1 rounded-full w-fit ${statusConfig[status]}`}
        >
          {status}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        <a
          href={overleafUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
        >
          <ExternalLink size={13} />
          Open in Overleaf
        </a>

        <Divider />

        <button
          onClick={() => setShowAssign((v) => !v)}
          className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200"
        >
          <UserPlus size={13} />
          Assign Reviewer
        </button>

        {showAssign && (
          <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl p-3.5 flex flex-col gap-2.5">
            <input
              value={newReviewer}
              onChange={(e) => setNewReviewer(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAssign()}
              placeholder="Reviewer name..."
              className="bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
            />
            <div className="flex gap-2">
              <button
                onClick={handleAssign}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition"
              >
                Assign
              </button>
              <button
                onClick={() => setShowAssign(false)}
                className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-200 text-xs transition"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        )}

        {flash && (
          <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-xs">
            <CheckCircle size={13} /> Reviewer assigned
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">None assigned yet</p>
        ) : (
          reviewers.map((r, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                {r.avatar}
              </div>
              <span className="text-xs text-foreground font-medium flex-1">{r.name}</span>
              <button
                onClick={() => setReviewers((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-muted-foreground hover:text-red-500 transition-colors p-0.5 rounded"
              >
                <X size={12} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
