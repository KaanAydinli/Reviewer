'use client';

import { useState } from 'react';
import { ExternalLink, Star, CheckCircle, Clock, Trophy, XCircle, RefreshCw } from 'lucide-react';
import type { ReviewerInfo, PaperOut, AuthorSubmissionRequestOut } from '@/lib/api';
import { VenueSelector } from '@/components/venues/VenueSelector';
import { PaperStatusType } from './PaperDetailPanel';

type AuthorPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: ReviewerInfo[];
  authorSubmissionRequest?: AuthorSubmissionRequestOut;
  onPaperUpdated?: (paper: PaperOut) => void;
  venueId?: number | null;
};

const STATUS_CONFIG: Record<PaperStatusType, { label: string; color: string }> = {
  reviewer_assignment: { label: 'Reviewer Assignment', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  venue_decision: { label: 'Venue Decision', color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400' },
  in_review: { label: 'In Review', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  review_done: { label: 'Review Done', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
  accepted: { label: 'Accepted', color: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  change_required: { label: 'Change Required', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
};

const STAGE_MESSAGES: Partial<Record<PaperStatusType, string>> = {
  reviewer_assignment: 'The host is assigning reviewers for your paper.',
  venue_decision: 'Reviewers have been confirmed. The host is selecting the submission venue.',
  in_review: 'Your paper is currently being reviewed.',
  review_done: 'All reviewers have completed their reviews. Awaiting the host\'s decision.',
};

function StarRating({ reviewerId, onRate }: { reviewerId: string; onRate: (id: string, v: number) => void }) {
  const [hover, setHover] = useState(0);
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((val) => (
        <button
          key={val}
          onMouseEnter={() => setHover(val)}
          onMouseLeave={() => setHover(0)}
          onClick={() => { setSelected(val); onRate(reviewerId, val); }}
          className="transition-transform hover:scale-110"
        >
          <Star
            size={13}
            className={`transition-colors ${val <= (hover || selected) ? 'fill-amber-400 text-amber-400' : 'text-neutral-300 dark:text-neutral-600'}`}
          />
        </button>
      ))}
    </div>
  );
}

export function AuthorPaperView({ paperId, overleafUrl, status, reviewers, onPaperUpdated, venueId: initialVenueId = null }: AuthorPaperViewProps) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [venueId, setVenueId] = useState<number | null>(initialVenueId);
  const statusCfg = STATUS_CONFIG[status];
  const stageMessage = STAGE_MESSAGES[status];

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Author View
      </span>

      {/* Status badge */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">Status</span>
        <span className={`text-xs font-semibold px-3 py-1.5 rounded-full w-fit ${statusCfg.color}`}>
          {statusCfg.label}
        </span>
      </div>

      {/* Stage message / venue selection */}
      {status === 'venue_decision' ? (
        <div className="flex flex-col gap-2">
          <div className="p-3 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20">
            <p className="text-xs font-semibold text-violet-800 dark:text-violet-200 mb-1">Select venue for submission</p>
            <p className="text-[10px] text-violet-700 dark:text-violet-400">Choose an existing venue or create a new one.</p>
          </div>
          <VenueSelector
            paperId={paperId}
            selectedVenueId={venueId}
            onVenueSelected={(updated) => {
              setVenueId(updated.venue_id ?? null);
              onPaperUpdated?.(updated);
            }}
          />
        </div>
      ) : stageMessage ? (
        <div className="flex items-start gap-2 px-3 py-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl">
          <Clock size={13} className="text-neutral-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{stageMessage}</p>
        </div>
      ) : null}

      {/* Outcome banners */}
      {status === 'accepted' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
          <Trophy size={18} className="text-green-600 dark:text-green-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-green-800 dark:text-green-300">Paper Accepted!</p>
            <p className="text-xs text-green-700 dark:text-green-400 mt-0.5">Congratulations — your paper has been accepted for publication.</p>
          </div>
        </div>
      )}
      {status === 'rejected' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <XCircle size={18} className="text-red-500 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-red-800 dark:text-red-300">Paper Rejected</p>
            <p className="text-xs text-red-700 dark:text-red-400 mt-0.5">The venue has declined this submission. A new round may be started.</p>
          </div>
        </div>
      )}
      {status === 'change_required' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl">
          <RefreshCw size={16} className="text-orange-600 dark:text-orange-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-orange-800 dark:text-orange-300">Changes Required</p>
            <p className="text-xs text-orange-700 dark:text-orange-400 mt-0.5">Revisions are needed. Update your paper in Overleaf and wait for the host to start the next round.</p>
          </div>
        </div>
      )}

      {/* Overleaf link */}
      <a
        href={overleafUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <ExternalLink size={13} />
        Open in Overleaf
      </a>

      {/* Reviewers */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">No reviewers assigned yet</p>
        ) : (
          reviewers.map((r) => (
            <div
              key={r.id}
              className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl px-3 py-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                  {r.avatar}
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-xs text-neutral-900 dark:text-white font-medium block">{r.name}</span>
                  {r.review_complete ? (
                    <span className="text-[10px] text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
                      <CheckCircle size={10} /> Review complete
                    </span>
                  ) : (
                    <span className="text-[10px] text-neutral-400">Pending review</span>
                  )}
                </div>
              </div>
              {r.review_complete && (
                <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  <span className="text-xs text-neutral-400">Rate this reviewer</span>
                  <div className="flex items-center gap-1.5">
                    <StarRating
                      reviewerId={r.id}
                      onRate={(id, v) => setRatings((p) => ({ ...p, [id]: v }))}
                    />
                    {ratings[r.id] && (
                      <span className="text-xs text-amber-500 font-medium">{ratings[r.id]}/5</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
