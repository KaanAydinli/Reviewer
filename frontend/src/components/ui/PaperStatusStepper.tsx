import { CheckCircle2, Circle, Trophy, XCircle, RefreshCw } from 'lucide-react';
import type { PaperStatusType } from '../lab/paper/PaperDetailPanel';

type PaperStatusStepperProps = {
  status: PaperStatusType;
};

const STAGES: { id: string; label: string }[] = [
  { id: 'reviewer_assignment', label: 'Assigning' },
  { id: 'venue_decision', label: 'Venue' },
  { id: 'in_review', label: 'In Review' },
  { id: 'review_done', label: 'Review Done' },
];

const STAGE_INDEX: Record<string, number> = {
  reviewer_assignment: 0,
  venue_decision: 1,
  in_review: 2,
  review_done: 3,
};

const OUTCOMES: Record<string, { label: string; color: string; Icon: React.ElementType }> = {
  accepted: { label: 'Accepted', color: '#10b981', Icon: Trophy },
  rejected: { label: 'Rejected', color: '#ef4444', Icon: XCircle },
  change_required: { label: 'Changes', color: '#f97316', Icon: RefreshCw },
};

export function PaperStatusStepper({ status }: PaperStatusStepperProps) {
  const isOutcome = status in OUTCOMES;
  const isDraft = status === 'draft';

  const activeIndex = isDraft ? -1 : (isOutcome ? STAGES.length : (STAGE_INDEX[status] ?? -1));

  const outcomeEntry = isOutcome ? OUTCOMES[status] : null;

  const steps = [
    ...STAGES,
    ...(isOutcome && outcomeEntry
      ? [{ id: status, label: outcomeEntry.label }]
      : [{ id: 'outcome', label: 'Outcome' }]),
  ];

  return (
    <div className="w-full flex items-center justify-between mb-4 mt-2 px-1">
      {steps.map((step, index) => {
        const isCompleted = activeIndex >= index;
        const isCurrent = activeIndex === index;
        const isOutcomeStep = index === steps.length - 1 && isOutcome && outcomeEntry;

        return (
          <div key={step.id} className="flex-1 flex items-center relative">
            <div className="relative flex flex-col items-center group">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all duration-300 z-10 ${
                  isOutcomeStep
                    ? 'scale-110 shadow-md'
                    : isCompleted
                    ? isCurrent
                      ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/20 scale-110'
                      : 'bg-emerald-500 border-emerald-500 text-white'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-400'
                }`}
                style={
                  isOutcomeStep && outcomeEntry
                    ? { backgroundColor: outcomeEntry.color, borderColor: outcomeEntry.color, color: '#fff' }
                    : undefined
                }
              >
                {isOutcomeStep && outcomeEntry ? (
                  <outcomeEntry.Icon size={13} className="text-white" />
                ) : isCompleted && !isCurrent ? (
                  <CheckCircle2 size={16} className="text-white" />
                ) : (
                  <Circle size={8} className={isCurrent ? 'fill-white text-white' : 'fill-current'} />
                )}
              </div>
              <span
                className={`absolute top-9 text-[10px] font-semibold tracking-wide uppercase whitespace-nowrap transition-colors ${
                  isOutcomeStep && outcomeEntry
                    ? ''
                    : isCurrent
                    ? 'text-blue-600 dark:text-blue-400'
                    : isCompleted
                    ? 'text-emerald-600 dark:text-emerald-500'
                    : 'text-neutral-400 dark:text-neutral-500'
                }`}
                style={
                  isOutcomeStep && outcomeEntry ? { color: outcomeEntry.color } : undefined
                }
              >
                {step.label}
              </span>
            </div>

            {index < steps.length - 1 && (
              <div className="flex-1 mx-2 relative top-[-10px]">
                <div className="absolute top-1/2 left-0 right-0 h-[2px] -translate-y-1/2 bg-neutral-200 dark:bg-neutral-800 rounded-full" />
                <div
                  className="absolute top-1/2 left-0 h-[2px] -translate-y-1/2 bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                  style={{ width: activeIndex > index ? '100%' : '0%' }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
