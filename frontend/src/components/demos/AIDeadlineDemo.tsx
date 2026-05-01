"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Calendar, Clock, Check, AlertTriangle } from "lucide-react"

const REVIEWERS = [
  { name: "Sarah Chen", initials: "SC", color: "#3b82f6", paper: "Attention Mechanisms..." },
  { name: "James Park", initials: "JP", color: "#f59e0b", paper: "Gradient-Free Optim..." },
  { name: "Priya Sharma", initials: "PS", color: "#ec4899", paper: "Federated Learning..." },
  { name: "David Okafor", initials: "DO", color: "#8b5cf6", paper: "Causal Inference..." },
]

const DAYS = ["Mon 3", "Tue 4", "Wed 5", "Thu 6", "Fri 7", "Sat 8", "Sun 9", "Mon 10", "Tue 11", "Wed 12", "Thu 13", "Fri 14"]
const DAY_COUNT = DAYS.length

const DEADLINES: [number, number][] = [
  [0, 5],
  [1, 7],
  [0, 9],
  [2, 11],
]

type Phase = "idle" | "scheduling" | "complete"

type AIDeadlineDemoProps = {
  isActive?: boolean
  onComplete?: () => void
}

export default function AIDeadlineDemo({ isActive = true, onComplete }: AIDeadlineDemoProps) {
  const [phase, setPhase] = useState<Phase>("idle")
  const [visibleRows, setVisibleRows] = useState(-1)
  const [todayMarker, setTodayMarker] = useState(-1)
  const [reportedComplete, setReportedComplete] = useState(false)

  const reset = useCallback(() => {
    setPhase("idle")
    setVisibleRows(-1)
    setTodayMarker(-1)
    setReportedComplete(false)
  }, [])

  useEffect(() => {
    if (!isActive) return
    reset()

    const t1 = setTimeout(() => setPhase("scheduling"), 600)

    const rowTimers: ReturnType<typeof setTimeout>[] = [t1]
    REVIEWERS.forEach((_, i) => {
      const t = setTimeout(() => setVisibleRows(i), 1200 + i * 800)
      rowTimers.push(t)
    })

    const t2 = setTimeout(() => setTodayMarker(3), 1200 + REVIEWERS.length * 800 + 400)
    rowTimers.push(t2)

    const t3 = setTimeout(() => setPhase("complete"), 1200 + REVIEWERS.length * 800 + 1200)
    rowTimers.push(t3)

    return () => rowTimers.forEach(clearTimeout)
  }, [isActive, reset])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "complete") return
    if (reportedComplete) return
    setReportedComplete(true)
    onComplete?.()
  }, [isActive, phase, reportedComplete, onComplete])

  const colWidth = 100 / DAY_COUNT

  return (
    <div
      className="rounded-xl overflow-hidden border border-border/50 bg-card/60 backdrop-blur-sm"
      style={{
        height: 255,
      }}
    >
      <div
        className="flex items-center justify-between px-3.5 py-1.5 bg-card/80 backdrop-blur-sm border-b border-border/30"
      >
        <div className="flex items-center gap-2">
          <Calendar size={13} style={{ color: "#47a141" }} />
          <span className="text-xs font-medium text-foreground/70">
            Review Timeline
          </span>
          <span className="text-xs text-muted-foreground">
            — March 2026
          </span>
        </div>

        <AnimatePresence mode="wait">
          {phase === "scheduling" && visibleRows < REVIEWERS.length - 1 && (
            <motion.div
              key="scheduling"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1.5"
            >
              <motion.div
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "#f59e0b" }}
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
              />
              <span className="text-xs" style={{ color: "#f59e0b" }}>
                Scheduling...
              </span>
            </motion.div>
          )}
          {phase === "complete" && (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 bg-primary/15 border border-primary/30"
            >
              <Check size={10} style={{ color: "#47a141" }} />
              <span className="text-xs font-medium text-primary">
                All Scheduled
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div
        className="flex border-b border-border/30 bg-card/50"
        style={{
          paddingLeft: 116,
        }}
      >
        {DAYS.map((day, i) => (
          <div
            key={day}
            style={{
              width: `${colWidth}%`,
              fontSize: "8px",
              color: todayMarker === i ? "#47a141" : undefined,
              fontWeight: todayMarker === i ? 600 : 400,
              letterSpacing: "0.02em",
            }}
            className={`text-center py-1 relative ${
              todayMarker === i ? "text-primary" : "text-muted-foreground"
            }`}
          >
            {day}
            {todayMarker === i && (
              <motion.div
                initial={{ opacity: 0, scaleY: 0 }}
                animate={{ opacity: 1, scaleY: 1 }}
                className="absolute left-1/2 -translate-x-1/2 bottom-0"
                style={{
                  width: 1,
                  height: "100%",
                  backgroundColor: "#47a14140",
                  transformOrigin: "bottom",
                }}
              />
            )}
          </div>
        ))}
      </div>

      <div className="relative bg-card/30" style={{ height: 172 }}>
        {todayMarker >= 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="absolute top-0 bottom-0 z-0"
            style={{
              left: `calc(116px + ${(todayMarker + 0.5) * colWidth}%)`,
              width: 1,
              background: "linear-gradient(to bottom, #47a14140, #47a14108)",
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-0.5 bg-primary/20 border border-primary/30"
            >
              <span className="text-primary font-semibold" style={{ fontSize: "7px" }}>TODAY</span>
            </motion.div>
          </motion.div>
        )}

        {REVIEWERS.map((reviewer, i) => {
          const [startDay, endDay] = DEADLINES[i]
          const isVisible = visibleRows >= i
          const barLeft = (startDay / DAY_COUNT) * 100
          const barWidth = ((endDay - startDay + 1) / DAY_COUNT) * 100
          const isOverdue = todayMarker >= 0 && todayMarker > endDay
          const daysLeft = todayMarker >= 0 ? endDay - todayMarker : null

          return (
            <div
              key={`row-${i}`}
              className="flex items-center relative border-b border-border/30"
              style={{
                height: 42,
              }}
            >
              <AnimatePresence>
                {isVisible && (
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="flex items-center gap-2 px-3 flex-shrink-0"
                    style={{ width: 116 }}
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${reviewer.color}20`, border: `1px solid ${reviewer.color}30` }}
                    >
                      <span style={{ fontSize: "9px", color: reviewer.color, fontWeight: 700 }}>
                        {reviewer.initials}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div
                        className="font-medium truncate text-foreground/80"
                        style={{ fontSize: "10px", lineHeight: 1.3 }}
                      >
                        {reviewer.name}
                      </div>
                      <div
                        className="truncate text-muted-foreground"
                        style={{ fontSize: "8px", lineHeight: 1.3 }}
                      >
                        {reviewer.paper}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex-1 relative h-full">
                <AnimatePresence>
                  {isVisible && (
                    <>
                      <motion.div
                        initial={{ scaleX: 0, opacity: 0 }}
                        animate={{ scaleX: 1, opacity: 1 }}
                        transition={{ duration: 0.6, delay: 0.15, ease: "easeOut" }}
                        className="absolute top-1/2 -translate-y-1/2 rounded-full flex items-center justify-between px-2"
                        style={{
                          left: `${barLeft}%`,
                          width: `${barWidth}%`,
                          height: 26,
                          backgroundColor: `${reviewer.color}15`,
                          border: `1px solid ${reviewer.color}25`,
                          transformOrigin: "left center",
                        }}
                      >
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.5, type: "spring", stiffness: 400 }}
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: reviewer.color }}
                        />

                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: 0.7 }}
                          className="flex items-center gap-1"
                        >
                          <Clock size={7} style={{ color: `${reviewer.color}99` }} />
                          <span style={{ fontSize: "8px", color: `${reviewer.color}cc`, fontWeight: 500 }}>
                            {DAYS[endDay]}
                          </span>
                        </motion.div>
                      </motion.div>

                      {daysLeft !== null && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.9 }}
                          className="absolute rounded-full px-1.5 py-0.5 flex items-center gap-1"
                          style={{
                            left: `${barLeft + barWidth / 2}%`,
                            transform: "translateX(-50%)",
                            top: "calc(50% + 17px)",
                            backgroundColor: isOverdue ? "#ef444415" : daysLeft <= 2 ? "#f59e0b12" : "transparent",
                          }}
                        >
                          {isOverdue ? (
                            <>
                              <AlertTriangle size={7} style={{ color: "#ef4444" }} />
                              <span style={{ fontSize: "7px", color: "#ef4444", fontWeight: 600 }}>OVERDUE</span>
                            </>
                          ) : daysLeft <= 2 ? (
                            <>
                              <Clock size={7} style={{ color: "#f59e0b" }} />
                              <span style={{ fontSize: "7px", color: "#f59e0b", fontWeight: 500 }}>
                                {daysLeft}d left
                              </span>
                            </>
                          ) : (
                            <span style={{ fontSize: "7px", color: "#3d4555" }}>
                              {daysLeft}d left
                            </span>
                          )}
                        </motion.div>
                      )}
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
