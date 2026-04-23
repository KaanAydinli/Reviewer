"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import AIAssignDemo from "@/components/demos/AIAssignDemo";
import AIDeadlineDemo from "@/components/demos/AIDeadlineDemo";
import AIReviewDemo from "@/components/demos/AIReviewDemo";
import AIReadingDemo from "@/components/demos/AIReadingDemo";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

export function WavyScrollLine() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [cycleKey, setCycleKey] = useState(0);
  const [pathTarget, setPathTarget] = useState(0);

  const moveMs = 1100;
  const startDelayMs = 450;
  const checkpoints = [0.16, 0.38, 0.62, 0.84, 1];

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setPathTarget(checkpoints[0]);
      setTimeout(() => {
        if (cancelled) return;
        setActiveStep(0);
      }, moveMs);
    }, startDelayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cycleKey]);

  const handleStepComplete = useCallback(
    (step: number) => {
      if (activeStep !== step) return;

      setActiveStep(-1);

      if (step < 3) {
        setPathTarget(checkpoints[step + 1]);
        setTimeout(() => {
          setActiveStep(step + 1);
        }, moveMs);
        return;
      }

      setPathTarget(checkpoints[4]);
      setTimeout(() => {
        setPathTarget(0);
        setTimeout(() => {
          setCycleKey((k) => k + 1);
        }, 950);
      }, 1000);
    },
    [activeStep]
  );

  // Example placeholder features to map over
  const features = [
    {
      title: "Assign Context",
      desc: "Automate lab distribution",
      align: "left",
    },
    {
      title: "Process Language",
      desc: "AI reads the LaTeX files",
      align: "right",
    },
    {
      title: "Keep Track",
      desc: "Keep track of deadlines and progress",
      align: "left",
    },
    {
      title: "AI Feedback",
      desc: "Delivers inline comments to reviewers",
      align: "right",
    },
  ];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[1100px] flex items-start justify-center mt-8 mb-24 overflow-hidden select-none"
    >
      {/* Background dashed path */}
      <svg
        viewBox="0 0 200 1050"
        className="absolute left-1/2 -translate-x-1/2 w-[200px] h-full stroke-border dark:stroke-white/10 pointer-events-none"
        preserveAspectRatio="none"
        fill="transparent"
      >
        <path
          d="M 100 50 C 150 120, 150 180, 100 250 C 50 320, 50 380, 100 450 C 150 520, 150 580, 100 650 C 50 720, 50 780, 100 850"
          strokeWidth="2"
          strokeDasharray="6 6"
        />
      </svg>

      {/* Animated glowing path */}
      <svg
        viewBox="0 0 200 1050"
        className="absolute left-1/2 -translate-x-1/2 w-[200px] h-full stroke-primary drop-shadow-[0_0_12px_rgba(65,120,192,0.6)] pointer-events-none"
        preserveAspectRatio="none"
        fill="transparent"
      >
        <motion.path
          d="M 100 50 C 150 120, 150 180, 100 250 C 50 320, 50 380, 100 450 C 150 520, 150 580, 100 650 C 50 720, 50 780, 100 850"
          strokeWidth="4"
          strokeLinecap="round"
          animate={{ pathLength: pathTarget }}
          transition={{ duration: moveMs / 1000, ease: "easeInOut" }}
        />
      </svg>

      {/* Icon that follows the path perfectly */}
      <div className="absolute left-1/2 -translate-x-1/2 w-[200px] h-full pointer-events-none z-10 hidden xl:block">
        <motion.div
          className="absolute flex items-center justify-center w-12 h-12 bg-background border border-border/50 rounded-full shadow-lg pointer-events-auto"
          style={{
            offsetPath:
              'path("M 100 50 C 150 120, 150 180, 100 250 C 50 320, 50 380, 100 450 C 150 520, 150 580, 100 650 C 50 720, 50 780, 100 850")',
            offsetRotate: "0deg",
          }}
          animate={{
            offsetDistance: `${pathTarget * 100}%`,
            opacity: pathTarget > 0.01 ? 1 : 0,
          }}
          transition={{ duration: moveMs / 1000, ease: "easeInOut" }}
        >
          <Sparkles className="w-6 h-6 text-primary" />
        </motion.div>
      </div>

      <div className="absolute inset-0 w-full h-full pointer-events-none">
        {features.map((feature, idx) => {

          const nodeTopPercents = [0, 15, 35, 50];
          const topPosition = `${nodeTopPercents[idx]}%`;

          return (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
              key={idx}
              className={`absolute flex flex-col ${
                idx === 0
                  ? "w-[290px] sm:w-[430px] lg:w-[540px]"
                  : idx === 1 || idx === 2 || idx === 3
                  ? "w-[310px] sm:w-[460px] lg:w-[580px]"
                  : "w-[280px] sm:w-[340px] lg:w-[400px]"
              } ${
                idx === 1
                  ? "right-[2%] md:right-[4%] lg:right-[6%] items-start text-left"
                  : idx === 3
                  ? "right-[2%] md:right-[4%] lg:right-[6%] items-start text-left"
                  : feature.align === "left"
                  ? "left-[2%] md:left-[4%] lg:left-[6%] items-end text-right"
                  : "right-[2%] md:right-[4%] lg:right-[6%] items-start text-left"
              }`}
              style={{ top: topPosition }}
            >
              {/* Image Placeholder or Demo */}
              <div className="w-[100%] rounded-2xl overflow-hidden relative mb-3 pointer-events-auto">
                {idx === 0 ? (
                  <AIAssignDemo
                    key={`assign-${cycleKey}`}
                    isActive={activeStep === 0}
                    onComplete={() => handleStepComplete(0)}
                  />
                ) : idx === 1 ? (
                  <AIReadingDemo
                    key={`read-${cycleKey}`}
                    isActive={activeStep === 1}
                    onComplete={() => handleStepComplete(1)}
                  />
                ) : idx === 2 ? (
                  <AIDeadlineDemo
                    key={`deadline-${cycleKey}`}
                    isActive={activeStep === 2}
                    onComplete={() => handleStepComplete(2)}
                  />
                ) : idx === 3 ? (
                  <AIReviewDemo
                    key={`review-${cycleKey}`}
                    isActive={activeStep === 3}
                    onComplete={() => handleStepComplete(3)}
                  />
                ) : (
                  <div className="aspect-video bg-secondary border border-border/50 shadow-xl flex items-center justify-center">
                    <span className="text-muted-foreground/50 font-medium">
                      Image {idx + 1}
                    </span>
                  </div>
                )}
              </div>

              <h3 className="text-xl font-bold text-foreground mb-1 pointer-events-auto">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground pointer-events-auto max-w-[80%]">
                {feature.desc}
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
