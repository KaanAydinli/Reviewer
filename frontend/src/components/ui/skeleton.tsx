import { type HTMLAttributes } from 'react';

export function Skeleton({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`animate-pulse rounded-md bg-neutral-200/70 dark:bg-neutral-800/70 ${className}`}
      {...rest}
    />
  );
}

export function PaperCardSkeleton() {
  return (
    <div className="flex min-h-[200px] flex-col gap-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40 p-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="mt-auto flex items-center gap-2">
        <Skeleton className="h-6 w-6 rounded-full" />
        <Skeleton className="h-6 w-6 rounded-full" />
        <Skeleton className="h-6 w-6 rounded-full" />
        <Skeleton className="ml-auto h-3 w-16" />
      </div>
    </div>
  );
}

export function PapersGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <PaperCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ActivityFeedSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ol className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <li
          key={i}
          className="flex items-start gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/60 px-3 py-2"
        >
          <Skeleton className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ReviewerListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <li
          key={i}
          className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 px-3 py-2"
        >
          <Skeleton className="h-8 w-8 flex-shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-5 w-12 rounded-md" />
        </li>
      ))}
    </ul>
  );
}

export function PaperDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <Skeleton className="h-9 w-40 rounded-xl" />
      </div>

      <Skeleton className="h-2 w-full rounded-full" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-3">
          <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-5 py-6">
            <Skeleton className="mx-auto h-4 w-3/4" />
            <Skeleton className="mx-auto h-3 w-1/2" />
            <div className="mt-5 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-2.5 w-1/3" />
                  <Skeleton className="h-1.5 w-full rounded-full" />
                  <Skeleton className="h-1.5 w-11/12 rounded-full" />
                  <Skeleton className="h-1.5 w-4/5 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 shadow-sm">
            <div className="mb-4 space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-72" />
            </div>
            <ReviewerListSkeleton count={4} />
          </div>
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6">
            <Skeleton className="mb-4 h-5 w-32" />
            <ActivityFeedSkeleton count={3} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function LabAnalyticsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <Skeleton className="mb-4 h-3 w-56" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 py-2.5 last:border-none"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="h-3 w-6" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-2.5 w-40" />
              </div>
            </div>
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <Skeleton className="mb-4 h-3 w-40" />
        <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1">
          {Array.from({ length: 91 }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-full rounded-sm" />
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <Skeleton className="mb-4 h-3 w-44" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function LabContentSkeleton() {
  return (
    <div className="max-w-[90rem] mx-auto px-6 py-10 w-full">
      <div className="mb-8 glass-card rounded-3xl p-8 relative overflow-hidden">
        <div className="flex w-full justify-between items-start gap-6">
          <div className="flex-1 min-w-0">
            <Skeleton className="h-9 w-72 max-w-full" />
            <div className="mt-3 space-y-2">
              <Skeleton className="h-3.5 w-full max-w-md" />
              <Skeleton className="h-3.5 w-5/6 max-w-sm" />
            </div>
            <div className="flex flex-wrap gap-4 mt-8">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="px-5 py-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 space-y-2"
                >
                  <Skeleton className="h-6 w-8" />
                  <Skeleton className="h-2 w-16" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-end gap-6 flex-shrink-0">
            <Skeleton className="w-24 h-24 rounded-2xl" />
            <Skeleton className="h-7 w-32 rounded-xl" />
          </div>
        </div>
      </div>

      <div className="glass-card rounded-3xl overflow-hidden relative">
        <div className="flex gap-1 border-b border-neutral-200 dark:border-neutral-800 px-6 py-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-24 rounded-xl" />
          ))}
        </div>
        <div className="p-8 space-y-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-1 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-16 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-8 w-full max-w-xs rounded-xl" />
          </div>
          <PapersGridSkeleton count={4} />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <main className="flex-1 flex flex-col">
      <section className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-20 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
          </div>
        </div>

        <div className="mb-4 h-px w-full bg-neutral-200 dark:bg-neutral-800 opacity-60" />

        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-72" />
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40 p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-12 w-12 rounded-xl" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-5/6" />
                </div>
                <div className="flex items-center gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-6 py-10">
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-3 w-72" />
      </div>
      <div className="flex items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-10">
      <Skeleton className="h-7 w-48" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-32 rounded-xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        ))}
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
