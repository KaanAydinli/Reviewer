"use client";

import { useEffect, useMemo, useState } from "react";
import LabActivityChart from "./LabActivityChart";
import LabHeatmap from "./LabHeatmap";
import AttendeeStats from "./AttendeeStats";
import ReviewerPerformanceSummary from "./ReviewerPerformanceSummary";
import { LabAnalyticsSkeleton } from "@/components/ui/skeleton";
import { formatIstanbulDateTime } from "../../../lib/time";
import {
  getReviewerDetail,
  getReviewerLeaderboard,
  listLabActivity,
  getReviewerStats,
  ACTIVITY_LABEL,
  type AiReviewerScoreEntry,
  type AiReviewerScorePayload,
  type PaperActivity,
  type ReviewerDetail,
  type ReviewerLeaderboardItem,
  type ReviewerStats,
} from "@/lib/papers";

function formatDate(iso: string) {
  try {
    return formatIstanbulDateTime(iso);
  } catch {
    return iso;
  }
}

function StarRow({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <span
          key={i}
          className={
            i < rating
              ? "text-amber-400"
              : "text-neutral-300 dark:text-neutral-700"
          }
        >
          ★
        </span>
      ))}
    </span>
  );
}

function AiBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-violet-300/60 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300"
      title="Score given by AI reviewer"
    >
      <span aria-hidden>✦</span>
      AI
    </span>
  );
}

function isAiScorePayload(payload: unknown): payload is AiReviewerScorePayload {
  if (!payload || typeof payload !== "object") return false;
  const p = payload as Record<string, unknown>;
  return p.source === "ai" && Array.isArray(p.scores);
}

function ReviewerDetailPanel({
  labId,
  userId,
  fallbackName,
  onClose,
}: {
  labId: string;
  userId: string;
  fallbackName: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ReviewerDetail | null>(null);
  const [stats, setStats] = useState<ReviewerStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setStats(null);
    setError(null);
    
    Promise.all([
      getReviewerDetail(labId, userId),
      getReviewerStats(labId, userId),
    ])
      .then(([d, s]) => {
        if (!cancelled) {
          setDetail(d);
          setStats(s);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    
    return () => {
      cancelled = true;
    };
  }, [labId, userId]);

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 bg-white/70 dark:bg-white/5 backdrop-blur space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold">
            {detail?.user.display_name ?? fallbackName}
          </h4>
          {detail?.user.email && (
            <p className="text-xs opacity-60">{detail.user.email}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border px-2 py-1 text-xs opacity-70 hover:opacity-100"
        >
          Close
        </button>
      </div>

      {error && <div className="text-sm text-red-500">{error}</div>}

      {stats && (
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="opacity-60 text-xs uppercase tracking-wide">
              On Time
            </div>
            <div className="text-xl font-semibold text-green-600">
              {stats.on_time}
            </div>
          </div>
          <div>
            <div className="opacity-60 text-xs uppercase tracking-wide">
              Missed
            </div>
            <div className="text-xl font-semibold text-red-600">
              {stats.missed}
            </div>
          </div>
          <div>
            <div className="opacity-60 text-xs uppercase tracking-wide">
              Pending
            </div>
            <div className="text-xl font-semibold text-amber-600">
              {stats.pending}
            </div>
          </div>
        </div>
      )}

      <ReviewerPerformanceSummary labId={labId} userId={userId} />

      {detail && (
        <>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <div className="opacity-60 text-xs uppercase tracking-wide">
                Average
              </div>
              <div className="text-xl font-semibold">
                {detail.rating_count
                  ? detail.average_rating.toFixed(2)
                  : "—"}
              </div>
            </div>
            <div>
              <div className="opacity-60 text-xs uppercase tracking-wide">
                Ratings
              </div>
              <div className="text-xl font-semibold">{detail.rating_count}</div>
            </div>
            <div>
              <div className="opacity-60 text-xs uppercase tracking-wide">
                Reviews done
              </div>
              <div className="text-xl font-semibold">
                {detail.completed_review_count}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {detail.ratings.length ? (
              detail.ratings.map((r) => (
                <div
                  key={r.rating_id}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 bg-white/60 dark:bg-white/5"
                >
                  <div className="flex items-center justify-between text-sm gap-2">
                    <div className="font-medium truncate">
                      {r.paper_title || "Untitled paper"}
                    </div>
                    <StarRow rating={Math.round(r.average_score)} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] uppercase tracking-wide opacity-70">
                    <span>Quality {r.quality_score}</span>
                    <span>Quantity {r.quantity_score}</span>
                    <span>Timeliness {r.timeliness_score}</span>
                    <span>Avg {r.average_score.toFixed(2)}</span>
                  </div>
                  <div className="mt-1 text-xs opacity-60 flex justify-between gap-3">
                    <span>
                      {r.rater?.display_name
                        ? `Rated by ${r.rater.display_name}`
                        : "Rated by host"}
                      {" · Round "}
                      {r.round}
                    </span>
                    <span>{formatDate(r.created_at)}</span>
                  </div>
                  {r.reason_text && (
                    <p className="mt-2 text-sm whitespace-pre-wrap">
                      {r.reason_text}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <div className="text-sm opacity-60">
                No ratings recorded yet.
              </div>
            )}
          </div>
        </>
      )}

      {!detail && !error && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-2.5 w-16 animate-pulse rounded bg-neutral-200/70 dark:bg-neutral-800/70" />
                <div className="h-6 w-12 animate-pulse rounded bg-neutral-200/70 dark:bg-neutral-800/70" />
              </div>
            ))}
          </div>
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70"
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function LabActivity({
  labId,
  mode = "host",
  currentUserId,
}: {
  labId: string;
  mode?: "host" | "attendee";
  currentUserId?: string;
}) {
  const [leaderboard, setLeaderboard] = useState<ReviewerLeaderboardItem[]>([]);
  const [activity, setActivity] = useState<PaperActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReviewerId, setSelectedReviewerId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      getReviewerLeaderboard(labId).catch(() => []),
      mode === "host"
        ? listLabActivity(labId).catch(() => [])
        : Promise.resolve<PaperActivity[]>([]),
    ]).then(([lb, act]) => {
      if (cancelled) return;
      setLeaderboard(lb);
      setActivity(act);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [labId, mode]);

  const reviewActivity = useMemo(
    () =>
      activity.filter(
        (a) =>
          a.event_type === "reviewer.completed" ||
          a.event_type === "ratings.submitted" ||
          a.event_type === "ai_review.scored",
      ),
    [activity],
  );

  const reviewerNameByUserId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of leaderboard) {
      map[r.user.id] = r.user.display_name;
    }
    return map;
  }, [leaderboard]);

  if (loading) {
    return <LabAnalyticsSkeleton />;
  }

  const selectedReviewer =
    selectedReviewerId &&
    leaderboard.find((r) => r.user.id === selectedReviewerId);

  if (mode === "attendee") {
    const me = currentUserId
      ? leaderboard.find((r) => r.user.id === currentUserId)
      : undefined;
    const top5 = leaderboard.slice(0, 5);

    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-2 text-sm uppercase tracking-wide opacity-70">
            My Average Rating
          </h3>
          <div className="text-3xl font-semibold text-green-600 dark:text-green-400">
            {me && me.rating_count > 0 ? me.average_rating.toFixed(2) : "—"}
          </div>
          <p className="text-xs opacity-60 mt-1">
            {me
              ? `${me.rating_count} rating${me.rating_count === 1 ? "" : "s"} · ${me.completed_review_count} review${me.completed_review_count === 1 ? "" : "s"} completed`
              : "No reviews yet"}
          </p>
        </div>

        {currentUserId && <AttendeeStats labId={labId} userId={currentUserId} />}
        {currentUserId && (
          <ReviewerPerformanceSummary labId={labId} userId={currentUserId} />
        )}

        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
            Top 5 Reviewers
          </h3>

          {top5.length ? (
            top5.map((r, i) => (
              <div
                key={r.user.id}
                className="flex justify-between items-center py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
              >
                <span className="flex gap-2 items-center">
                  <span className="opacity-50">{i + 1}.</span>
                  <span className="font-medium">{r.user.display_name}</span>
                </span>
                <span className="font-medium">
                  {r.rating_count
                    ? `${r.average_rating.toFixed(2)} ★ (${r.rating_count})`
                    : "—"}
                </span>
              </div>
            ))
          ) : (
            <div className="text-sm opacity-50">No reviewer scores</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* REVIEWERS — sorted by descending average */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
          Reviewers · ranked by average rating
        </h3>

        {leaderboard.length ? (
          leaderboard.map((r, i) => {
            const isOpen = selectedReviewerId === r.user.id;
            return (
              <button
                key={r.user.id}
                type="button"
                onClick={() =>
                  setSelectedReviewerId(isOpen ? null : r.user.id)
                }
                className={`w-full flex justify-between items-center py-2.5 px-2 rounded-lg text-sm text-left transition border-b border-neutral-200 dark:border-neutral-800 last:border-none ${
                  isOpen
                    ? "bg-primary/5 dark:bg-primary/10"
                    : "hover:bg-neutral-100/60 dark:hover:bg-white/5"
                }`}
              >
                <span className="flex gap-3 items-center min-w-0">
                  <span className="opacity-50 w-6 text-right">{i + 1}.</span>
                  <span className="flex flex-col min-w-0">
                    <span className="font-medium truncate">
                      {r.user.display_name}
                    </span>
                    <span className="text-xs opacity-60">
                      {r.rating_count} rating{r.rating_count === 1 ? "" : "s"}
                      {" · "}
                      {r.completed_review_count} review
                      {r.completed_review_count === 1 ? "" : "s"} completed
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {r.rating_count > 0 ? (
                    <>
                      <StarRow rating={Math.round(r.average_rating)} />
                      <span className="font-semibold tabular-nums">
                        {r.average_rating.toFixed(2)}
                      </span>
                    </>
                  ) : (
                    <span className="opacity-50 text-xs">no ratings</span>
                  )}
                </span>
              </button>
            );
          })
        ) : (
          <div className="text-sm opacity-50">No reviewers yet</div>
        )}

        {selectedReviewer && (
          <div className="mt-4">
            <ReviewerDetailPanel
              labId={labId}
              userId={selectedReviewer.user.id}
              fallbackName={selectedReviewer.user.display_name}
              onClose={() => setSelectedReviewerId(null)}
            />
          </div>
        )}
      </div>

      <LabHeatmap labId={labId} />
      <LabActivityChart labId={labId} />

      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
          Recent Review Activity
        </h3>

        {reviewActivity.length ? (
          reviewActivity.slice(0, 30).map((a) => {
            if (a.event_type === "ai_review.scored" && isAiScorePayload(a.payload)) {
              const entries = a.payload.scores as AiReviewerScoreEntry[];
              return (
                <div
                  key={a.id}
                  className="py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
                >
                  <div className="flex justify-between items-center">
                    <span className="flex items-center gap-2">
                      <AiBadge />
                      <span>{ACTIVITY_LABEL[a.event_type] ?? a.event_type}</span>
                    </span>
                    <span className="text-xs opacity-60">
                      {formatDate(a.created_at)}
                    </span>
                  </div>
                  {entries.length > 0 && (
                    <ul className="mt-2 space-y-1.5 pl-1">
                      {entries.map((entry, idx) => {
                        const name =
                          (entry.user_id &&
                            reviewerNameByUserId[entry.user_id]) ||
                          entry.author;
                        const denom = entry.score_out_of || 5;
                        const hasParts =
                          entry.quality_score !== undefined ||
                          entry.quantity_score !== undefined ||
                          entry.timeliness_score !== undefined;
                        return (
                          <li
                            key={`${a.id}-${idx}`}
                            className="rounded-md bg-violet-50/40 dark:bg-violet-500/5 px-2 py-1.5"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="font-medium truncate">
                                  {name}
                                </span>
                                {entry.rationale && (
                                  <span className="text-xs opacity-60 truncate">
                                    · {entry.rationale}
                                  </span>
                                )}
                              </span>
                              <span className="flex items-center gap-2 shrink-0">
                                <StarRow rating={Math.round(entry.score)} />
                                <span className="font-semibold tabular-nums text-xs">
                                  {entry.score}/{denom}
                                </span>
                              </span>
                            </div>
                            {hasParts && (
                              <div className="mt-1 flex flex-wrap gap-2 text-[11px] uppercase tracking-wide opacity-70">
                                {entry.quality_score !== undefined && (
                                  <span>Quality {entry.quality_score}</span>
                                )}
                                {entry.quantity_score !== undefined && (
                                  <span>Quantity {entry.quantity_score}</span>
                                )}
                                {entry.timeliness_score !== undefined && (
                                  <span>
                                    Timeliness {entry.timeliness_score}
                                  </span>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            }
            return (
              <div
                key={a.id}
                className="flex justify-between items-center py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
              >
                <span>
                  {ACTIVITY_LABEL[a.event_type] ?? a.event_type}
                </span>
                <span className="text-xs opacity-60">
                  {formatDate(a.created_at)}
                </span>
              </div>
            );
          })
        ) : (
          <div className="text-sm opacity-50">No review activity yet</div>
        )}
      </div>
    </div>
  );
}
