import { PaperDetailSkeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-neutral-950/40 backdrop-blur-md px-4 py-6 sm:px-6 sm:py-10">
      <div className="relative my-auto w-full max-w-6xl rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-2xl">
        <div className="px-6 py-7 sm:px-8 sm:py-8">
          <PaperDetailSkeleton />
        </div>
      </div>
    </div>
  );
}
