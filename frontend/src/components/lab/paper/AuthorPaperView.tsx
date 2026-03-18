'use client';

import { useState } from 'react';
import { ExternalLink, Star } from 'lucide-react';
import type { ReviewerInfo } from '@/lib/api';

type ReviewerWithCompletion = ReviewerInfo & { reviewComplete?: boolean };

type AuthorPaperViewProps = {
  overleafUrl: string;
  status: 'draft' | 'reviewing' | 'published';
  reviewers: ReviewerWithCompletion[];
};

const statusConfig = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
};

function StarRating({
  reviewerId,
  onRate,
}: {
  reviewerId: string;
  onRate: (id: string, v: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((val) => (
        <button
          key={val}
          onMouseEnter={() => setHover(val)}
          onMouseLeave={() => setHover(0)}
          onClick={() => {
            setSelected(val);
            onRate(reviewerId, val);
          }}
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

export function AuthorPaperView({ overleafUrl, status, reviewers }: AuthorPaperViewProps) {
  const [ratings, setRatings] = useState<Record<string, number>>({});

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Author View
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

      <a
        href={overleafUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <ExternalLink size={13} />
        Open in Overleaf
      </a>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">No reviewers yet</p>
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
                <div className="flex-1 min-w-0">
                  <span className="text-xs text-neutral-900 dark:text-white font-medium block">
                    {r.name}
                  </span>
                  <span
                    className={`text-xs ${r.reviewComplete ? 'text-green-600 dark:text-green-400' : 'text-neutral-400'}`}
                  >
                    {r.reviewComplete ? 'Review complete' : 'Pending'}
                  </span>
                </div>
              </div>
              {r.reviewComplete ? (
                <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  <span className="text-xs text-neutral-400">Rate</span>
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
              ) : (
                <p className="text-xs text-neutral-400 dark:text-neutral-600 italic border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  Available after review
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
