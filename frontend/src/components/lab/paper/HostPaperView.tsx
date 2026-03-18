'use client';

import { useState } from 'react';
import { ExternalLink, UserPlus, X, CheckCircle, Users, ChevronRight, Lock } from 'lucide-react';
import { assignReviewer, unassignReviewer } from '@/lib/api';
import type { ReviewerInfo } from '@/lib/api';
import { ReviewerProfilePanel } from './ReviewerProfilePanel';

const Divider = () => <div className="border-t border-border/60 my-4" />;

type HostPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: 'draft' | 'reviewing' | 'published';
  reviewers: ReviewerInfo[];
  onReviewersChange?: (reviewers: ReviewerInfo[]) => void;
};

const statusConfig = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
};

// Map a reviewer name to an id for demo purposes
// (in a real app, you'd pick from a member list with real IDs)
const DEMO_MEMBER_MAP: Record<string, string> = {
  'Emma Wilson': 'r1',
  'James Taylor': 'r2',
  'Sarah Lee': 'r3',
  'Michael Park': 'r4',
};

export function HostPaperView({
  paperId,
  overleafUrl,
  status,
  reviewers: initialReviewers,
  onReviewersChange,
}: HostPaperViewProps) {
  const [reviewers, setReviewers] = useState<ReviewerInfo[]>(initialReviewers);
  const [showAssign, setShowAssign] = useState(false);
  const [newReviewer, setNewReviewer] = useState('');
  const [flash, setFlash] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedReviewer, setSelectedReviewer] = useState<ReviewerInfo | null>(null);

  const handleAssign = async () => {
    const name = newReviewer.trim();
    if (!name) return;

    const reviewerId = DEMO_MEMBER_MAP[name];
    if (!reviewerId) {
      setError(`No member found for "${name}". Try: Emma Wilson, James Taylor, Sarah Lee, Michael Park`);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const updated = await assignReviewer(paperId, reviewerId);
      setReviewers(updated.reviewers);
      onReviewersChange?.(updated.reviewers);
      setNewReviewer('');
      setShowAssign(false);
      setFlash(true);
      setTimeout(() => setFlash(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign reviewer');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (reviewer: ReviewerInfo) => {
    setLoading(true);
    setError(null);
    try {
      const updated = await unassignReviewer(paperId, reviewer.id);
      setReviewers(updated.reviewers);
      onReviewersChange?.(updated.reviewers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove reviewer');
    } finally {
      setLoading(false);
    }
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

      {/* Reviewer count badge */}
      <div
        className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-muted/30"
      >
        <Users size={13} className="text-primary flex-shrink-0" />
        <span className="text-xs font-semibold text-foreground">
          {reviewers.length} Reviewer{reviewers.length !== 1 ? 's' : ''} assigned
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

        {/* Draft lock notice — no reviewers can be assigned to a draft */}
        {status === 'draft' ? (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400">
            <Lock size={13} className="flex-shrink-0" />
            <p className="text-xs leading-relaxed">
              <span className="font-semibold">Draft paper</span> — reviewers cannot be assigned until the paper is moved to reviewing.
            </p>
          </div>
        ) : (
          <>
            <button
              onClick={() => setShowAssign((v) => !v)}
              disabled={loading}
              className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50"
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
                  placeholder="Reviewer name (e.g. Emma Wilson)..."
                  className="bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleAssign}
                    disabled={loading}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                  >
                    {loading ? 'Assigning...' : 'Assign'}
                  </button>
                  <button
                    onClick={() => { setShowAssign(false); setError(null); }}
                    className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-200 text-xs transition"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
            )}

            {flash && (
              <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-xs">
                <CheckCircle size={13} /> Reviewer assigned
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">None assigned yet</p>
        ) : (
          reviewers.map((r) => (
            <div
              key={r.id}
              className="group flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2 hover:border-primary/40 hover:bg-muted/50 transition-colors cursor-pointer"
              onClick={() => setSelectedReviewer(r)}
              title="Click to view profile"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                {r.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-foreground font-medium block truncate">{r.name}</span>
                <span className="text-[10px] text-muted-foreground">{r.email}</span>
              </div>
              {/* View profile hint */}
              <ChevronRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
              <button
                onClick={(e) => { e.stopPropagation(); handleRemove(r); }}
                disabled={loading}
                className="text-muted-foreground hover:text-red-500 transition-colors p-0.5 rounded disabled:opacity-50"
              >
                <X size={12} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Reviewer profile drawer */}
      <ReviewerProfilePanel
        reviewer={selectedReviewer}
        onClose={() => setSelectedReviewer(null)}
      />
    </div>
  );
}
