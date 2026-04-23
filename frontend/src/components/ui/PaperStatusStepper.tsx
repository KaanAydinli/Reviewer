import { CheckCircle2, Circle } from 'lucide-react';
import type { PaperStatusType } from '../lab/paper/PaperDetailPanel';

type PaperStatusStepperProps = {
  status: PaperStatusType;
};

const baseSteps = [
  { id: 'waiting_review', label: 'Waiting Review' },
  { id: 'in_review', label: 'In Review' },
  { id: 'review_done', label: 'Review Done' },
  { id: 'submitted', label: 'Submitted' },
];

export function PaperStatusStepper({ status }: PaperStatusStepperProps) {
  // Determine if there is a final decision
  const hasDecision = status === 'accepted' || status === 'rejected';
  
  // Construct dynamic steps
  const steps = [...baseSteps];
  if (hasDecision) {
    steps.push({ 
      id: status, 
      label: status === 'accepted' ? 'Accepted' : 'Rejected' 
    });
  } else {
    // Add a ghost step for Final Decision
    steps.push({ id: 'decision', label: 'Venue Decision' });
  }

  // Find active index
  let activeIndex = -1;
  if (status !== 'draft') {
    if (status === 'waiting') activeIndex = 0;
    else if (status === 'reviewing') activeIndex = 1;
    else if (status === 'review_done') activeIndex = 2;
    else if (status === 'submitted') activeIndex = 3;
    else if (hasDecision) activeIndex = 4;
  }

  return (
    <div className="w-full flex items-center justify-between mb-4 mt-2 px-1">
      {steps.map((step, index) => {
        const isCompleted = activeIndex >= index;
        const isCurrent = activeIndex === index;
        
        return (
          <div key={step.id} className="flex-1 flex items-center relative">
            {/* Step Marker */}
            <div className="relative flex flex-col items-center group">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all duration-300 z-10 ${
                  isCompleted
                    ? isCurrent
                      ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/20 scale-110'
                      : 'bg-emerald-500 border-emerald-500 text-white'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-400'
                }`}
              >
                {isCompleted && !isCurrent ? (
                  <CheckCircle2 size={16} className="text-white" />
                ) : (
                  <Circle size={8} className={isCurrent ? 'fill-white text-white' : 'fill-current'} />
                )}
              </div>
              <span
                className={`absolute top-9 text-[10px] font-semibold tracking-wide uppercase whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'text-blue-600 dark:text-blue-400'
                    : isCompleted
                      ? 'text-emerald-600 dark:text-emerald-500'
                      : 'text-neutral-400 dark:text-neutral-500'
                }`}
              >
                {step.label}
              </span>
            </div>

            {/* Connecting Line (except for the last item) */}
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
