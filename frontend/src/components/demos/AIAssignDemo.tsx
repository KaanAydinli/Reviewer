"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { FileText, Check, UserPlus, Zap, Users } from "lucide-react"

const PAPERS = [
  {
    id: 0,
    title: "Attention Mechanisms in Transformer Models",
    authors: "Zhang, Li, & Wang",
    tag: "NLP",
    tagColor: "#3b82f6",
  },
  {
    id: 1,
    title: "Gradient-Free Optimization for Neural Architecture Search",
    authors: "Patel, Kim, & Torres",
    tag: "Optimization",
    tagColor: "#f59e0b",
  },
  {
    id: 2,
    title: "Federated Learning Under Non-IID Data Distributions",
    authors: "Nakamura, Chen, & Gupta",
    tag: "Distributed ML",
    tagColor: "#ec4899",
  },
]

const REVIEWERS = [
  { name: "Sarah Chen", initials: "SC", color: "#3b82f6", expertise: "NLP" },
  { name: "James Park", initials: "JP", color: "#f59e0b", expertise: "Optimization" },
  { name: "Priya Sharma", initials: "PS", color: "#ec4899", expertise: "Distributed Systems" },
  { name: "Maria Gonzalez", initials: "MG", color: "#06b6d4", expertise: "NLP" },
]

const ASSIGNMENTS: [number, number[]][] = [
  [0, [0, 3]],
  [1, [1]],
  [2, [2]],
]

type Phase = "idle" | "analyzing" | "assigning" | "complete"

type AIAssignDemoProps = {
  isActive?: boolean
  onComplete?: () => void
}

export default function AIAssignDemo({ isActive = true, onComplete }: AIAssignDemoProps) {
  const [phase, setPhase] = useState<Phase>("idle")
  const [analyzeProgress, setAnalyzeProgress] = useState(0)
  const [currentAssignmentStep, setCurrentAssignmentStep] = useState(-1)
  const [completedAssignments, setCompletedAssignments] = useState<Map<number, number[]>>(new Map())
  const [activePaper, setActivePaper] = useState(-1)
  const [flyingReviewers, setFlyingReviewers] = useState<number[]>([])
  const [showBadge, setShowBadge] = useState(false)
  const [cycleKey, setCycleKey] = useState(0)
  const [reportedComplete, setReportedComplete] = useState(false)

  const reset = useCallback(() => {
    setPhase("idle")
    setAnalyzeProgress(0)
    setCurrentAssignmentStep(-1)
    setCompletedAssignments(new Map())
    setActivePaper(-1)
    setFlyingReviewers([])
    setShowBadge(false)
    setReportedComplete(false)
    setCycleKey((k) => k + 1)
  }, [])

  useEffect(() => {
    if (!isActive) return
    reset()
  }, [isActive, reset])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "idle") return
    const t = setTimeout(() => setPhase("analyzing"), 500)
    return () => clearTimeout(t)
  }, [isActive, phase, cycleKey])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "analyzing") return
    if (analyzeProgress >= 100) {
      const t = setTimeout(() => setPhase("assigning"), 400)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setAnalyzeProgress((p) => Math.min(p + 4, 100)), 40)
    return () => clearTimeout(t)
  }, [isActive, phase, analyzeProgress])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "assigning") return
    const nextStep = currentAssignmentStep + 1
    if (nextStep >= ASSIGNMENTS.length) {
      const t = setTimeout(() => {
        setActivePaper(-1)
        setPhase("complete")
        setShowBadge(true)
      }, 600)
      return () => clearTimeout(t)
    }

    const [paperIdx, reviewerIdxs] = ASSIGNMENTS[nextStep]

    const t1 = setTimeout(() => {
      setActivePaper(paperIdx)
      setFlyingReviewers([])
    }, 300)

    const t2 = setTimeout(() => {
      setFlyingReviewers(reviewerIdxs)
    }, 700)

    const t3 = setTimeout(() => {
      setCompletedAssignments((prev) => {
        const next = new Map(prev)
        next.set(paperIdx, reviewerIdxs)
        return next
      })
      setActivePaper(-1)
      setFlyingReviewers([])
      setCurrentAssignmentStep(nextStep)
    }, 1400)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [isActive, phase, currentAssignmentStep])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "complete") return
    if (reportedComplete) return
    setReportedComplete(true)
    onComplete?.()
  }, [isActive, phase, reportedComplete, onComplete])

  const totalAssigned = Array.from(completedAssignments.values()).reduce(
    (sum, arr) => sum + arr.length,
    0
  )

  return (
    <div className="w-full max-w-3xl mx-auto" key={cycleKey}>
      <div
        className="rounded-xl overflow-hidden border border-border/50 bg-card/60 backdrop-blur-sm"
        style={{
          boxShadow:
            "0 0 0 1px rgba(71,161,65,0.08), 0 25px 60px -12px rgba(0,0,0,0.5)",
        }}
      >
        <div
          className="flex items-center justify-between px-4"
          style={{ height: "40px" }}
        >
          <div className="flex items-center gap-2 bg-card/80 backdrop-blur-sm rounded-lg px-3 py-1.5">
            <div className="flex gap-1.5">
              <div
                className="rounded-full"
                style={{ width: 10, height: 10, backgroundColor: "rgba(255,95,87,0.7)" }}
              />
              <div
                className="rounded-full"
                style={{ width: 10, height: 10, backgroundColor: "rgba(254,188,46,0.7)" }}
              />
              <div
                className="rounded-full"
                style={{ width: 10, height: 10, backgroundColor: "rgba(40,200,64,0.7)" }}
              />
            </div>
            <span
              className="font-mono ml-3 text-muted-foreground"
              style={{ fontSize: "11px" }}
            >
              Reviewer Assignment
            </span>
          </div>
          <AnimatePresence mode="wait">
            {phase === "analyzing" && (
              <motion.div
                key="analyze"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1"
                style={{ backgroundColor: "rgba(71,161,65,0.1)" }}
              >
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                >
                  <Zap className="w-3 h-3" style={{ color: "#47a141" }} />
                </motion.div>
                <span className="font-medium" style={{ fontSize: "10px", color: "#47a141" }}>
                  Analyzing Papers
                </span>
              </motion.div>
            )}
            {phase === "assigning" && (
              <motion.div
                key="assigning"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1"
                style={{ backgroundColor: "rgba(71,161,65,0.1)" }}
              >
                <motion.div
                  animate={{ scale: [1, 1.15, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                >
                  <UserPlus className="w-3 h-3" style={{ color: "#47a141" }} />
                </motion.div>
                <span className="font-medium" style={{ fontSize: "10px", color: "#47a141" }}>
                  Assigning Reviewers
                </span>
              </motion.div>
            )}
            {showBadge && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1"
                style={{ backgroundColor: "rgba(71,161,65,0.15)" }}
              >
                <Check className="w-3 h-3" style={{ color: "#47a141" }} />
                <span className="font-medium" style={{ fontSize: "10px", color: "#47a141" }}>
                  All Assigned
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {phase === "analyzing" && (
          <div className="bg-card/80 backdrop-blur-sm rounded-lg px-4 py-1">
            <div
              className="w-full rounded-full overflow-hidden bg-muted/50"
              style={{ height: "3px" }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: "#47a141" }}
                initial={{ width: "0%" }}
                animate={{ width: `${analyzeProgress}%` }}
                transition={{ duration: 0.12, ease: "easeOut" }}
              />
            </div>
          </div>
        )}

        <div className="flex bg-card/90 backdrop-blur-sm" style={{ height: "230px" }}>
          <div
            className="flex-1 py-1.5 px-3 flex flex-col gap-1 overflow-hidden bg-muted/30"
          >
            <div className="flex items-center gap-1.5 mb-1 flex-shrink-0">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              <span
                className="font-medium tracking-wide uppercase text-muted-foreground"
                style={{ fontSize: "10px" }}
              >
                Submitted Papers
              </span>
              <span
                className="ml-auto rounded-full text-center bg-muted text-muted-foreground"
                style={{
                  fontSize: "10px",
                  padding: "1px 7px",
                }}
              >
                {PAPERS.length}
              </span>
            </div>

            {PAPERS.map((paper) => {
              const isActive = activePaper === paper.id
              const isCompleted = completedAssignments.has(paper.id)
              const assignedRevs = completedAssignments.get(paper.id) || []

              return (
                <motion.div
                  key={`${cycleKey}-paper-${paper.id}`}
                  className="rounded-lg px-2 py-1.5 relative overflow-hidden flex-shrink-0 bg-card/50 backdrop-blur-sm border border-border/30"
                  style={{
                    borderLeft: isActive
                      ? "2px solid #47a141"
                      : isCompleted
                        ? `2px solid ${paper.tagColor}40`
                        : "2px solid transparent",
                  }}
                  animate={{
                    backgroundColor: isActive ? "rgba(71,161,65,0.06)" : undefined,
                  }}
                  transition={{ duration: 0.2 }}
                >
                  <div
                    className="text-xs font-medium leading-snug mb-1 pr-12 text-foreground/80"
                    style={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {paper.title}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground" style={{ fontSize: "9px" }}>
                        by {paper.authors}
                      </span>
                      <span
                        className="rounded-full px-1.5 py-px flex-shrink-0"
                        style={{
                          fontSize: "9px",
                          color: paper.tagColor,
                          backgroundColor: `${paper.tagColor}12`,
                        }}
                      >
                        {paper.tag}
                      </span>
                    </div>

                    {/* Show assigned reviewers inline */}
                    <div className="flex items-center gap-0.5">
                      <AnimatePresence>
                        {isActive && !isCompleted && flyingReviewers.length === 0 && (
                          <motion.span
                            key="matching"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            style={{ fontSize: "8px", color: "#47a141" }}
                          >
                            Finding...
                          </motion.span>
                        )}
                        {(() => {
                          const displayRevs = isCompleted
                            ? assignedRevs
                            : isActive
                              ? flyingReviewers
                              : []
                          return displayRevs.slice(0, 2).map((ri) => (
                            <motion.div
                              key={`rev-${ri}`}
                              initial={{ opacity: 0, x: isActive ? 20 : 0, scale: 0.5 }}
                              animate={{ opacity: 1, x: 0, scale: 1 }}
                              transition={{
                                type: "spring",
                                stiffness: 300,
                                damping: 20,
                              }}
                              className="rounded-full flex items-center px-1 py-0.5"
                              style={{ backgroundColor: `${REVIEWERS[ri].color}15` }}
                            >
                              <div
                                className="w-2.5 h-2.5 rounded-full flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: `${REVIEWERS[ri].color}30` }}
                              >
                                <span
                                  className="font-bold"
                                  style={{
                                    fontSize: "5px",
                                    color: REVIEWERS[ri].color,
                                    lineHeight: 1,
                                  }}
                                >
                                  {REVIEWERS[ri].initials}
                                </span>
                              </div>
                            </motion.div>
                          ))
                        })()}
                      </AnimatePresence>
                    </div>
                  </div>

                  <div style={{ minHeight: "8px" }} />
                </motion.div>
              )
            })}
          </div>

          <div className="w-px bg-border/50" />

          <div
            className="flex flex-col overflow-hidden bg-card/60 backdrop-blur-sm"
            style={{
              width: "170px",
              padding: "8px",
            }}
          >
            <div className="flex items-center gap-1 mb-1.5 flex-shrink-0">
              <Users className="w-3.5 h-3.5" style={{ color: "#47a141" }} />
              <span
                className="font-medium tracking-wide uppercase text-muted-foreground"
                style={{ fontSize: "10px" }}
              >
                Reviewer Pool
              </span>
              <span
                className="ml-auto rounded-full text-center bg-muted text-muted-foreground"
                style={{
                  fontSize: "10px",
                  padding: "1px 7px",
                }}
              >
                {totalAssigned}/{REVIEWERS.length}
              </span>
            </div>

            <div className="flex-1 flex flex-col gap-0.5">
              {REVIEWERS.map((reviewer, ri) => {
                const isAssigned = Array.from(completedAssignments.values()).some((arr) =>
                  arr.includes(ri)
                )
                const isFlying = flyingReviewers.includes(ri)
                const assignedPaper = Array.from(completedAssignments.entries()).find(
                  ([, revs]) => revs.includes(ri)
                )

                return (
                  <motion.div
                    key={`${cycleKey}-rev-${ri}`}
                    className="rounded-lg px-2 py-1 flex items-center gap-1.5 bg-card/40 backdrop-blur-sm border border-border/20"
                    animate={{
                      opacity: isFlying ? 0.5 : 1,
                      scale: isFlying ? 0.97 : 1,
                    }}
                    transition={{ duration: 0.2 }}
                  >
                    <div
                      className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 bg-muted/50 border border-border/30"
                    >
                      <span
                        className="font-bold text-muted-foreground"
                        style={{
                          fontSize: "6px",
                          color: isAssigned || isFlying ? reviewer.color : undefined,
                          lineHeight: 1,
                        }}
                      >
                        {reviewer.initials}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <div
                          className="text-xs truncate text-foreground/70"
                          style={{
                            fontSize: "10px",
                          }}
                        >
                          {reviewer.name}
                        </div>
                        <div className="text-muted-foreground" style={{ fontSize: "8px" }}>
                          {isFlying ? (
                            <motion.span
                              animate={{ opacity: [0.4, 1, 0.4] }}
                              transition={{ duration: 0.6, repeat: Infinity }}
                              style={{ color: "#47a141" }}
                            >
                              Assigning...
                            </motion.span>
                          ) : isAssigned && assignedPaper ? (
                            <span style={{ color: `${reviewer.color}90` }}>
                              Paper #{assignedPaper[0] + 1}
                            </span>
                          ) : (
                            <span>{reviewer.expertise}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex-shrink-0">
                      <AnimatePresence mode="wait">
                        {isAssigned ? (
                          <motion.div
                            key="check"
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 400, damping: 20 }}
                          >
                            <Check className="w-3 h-3" style={{ color: "#47a141" }} />
                          </motion.div>
                        ) : isFlying ? (
                          <motion.div
                            key="pulse"
                            animate={{ scale: [1, 1.3, 1] }}
                            transition={{ duration: 0.5, repeat: Infinity }}
                            className="rounded-full"
                            style={{
                              width: 5,
                              height: 5,
                              backgroundColor: "#47a141",
                            }}
                          />
                        ) : (
                          <div
                            key="dot"
                            className="rounded-full bg-muted"
                            style={{
                              width: 4,
                              height: 4,
                            }}
                          />
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )
              })}
            </div>

            <AnimatePresence>
              {showBadge && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                  className="rounded-lg px-3 py-2 mt-2 flex-shrink-0 bg-primary/10 border border-primary/20"
                >
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3 h-3" style={{ color: "#47a141" }} />
                    <span style={{ fontSize: "10px", color: "#47a141" }}>
                      {PAPERS.length} papers distributed
                    </span>
                  </div>
                  <div style={{ fontSize: "9px" }} className="text-muted-foreground mt-1">
                    {totalAssigned} reviewers assigned across all papers
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}
