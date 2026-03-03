"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Bot, FileText, BookOpen, Eye } from "lucide-react"

const LATEX_LINES = [
  { width: "50%", accent: true, section: "title" },
  { width: "38%", accent: false, section: "title" },
  { width: "70%", accent: false, section: "abstract" },
  { width: "95%", accent: false, section: "abstract" },
  { width: "60%", accent: true, section: "body" },
  { width: "88%", accent: false, section: "body" },
  { width: "75%", accent: false, section: "body" },
  { width: "42%", accent: true, section: "body" },
]

const SECTIONS = [
  { label: "Title & Authors", lines: [0, 1] },
  { label: "Abstract", lines: [2, 3] },
  { label: "Introduction", lines: [4, 5, 6, 7] },
]

type Phase = "idle" | "reading" | "summarizing" | "done"

type AIReadingDemoProps = {
  isActive?: boolean
  onComplete?: () => void
}

function ProgressBar({ progress }: { progress: number }) {
  return (
    <div className="w-full rounded-full overflow-hidden bg-muted/50" style={{ height: "3px" }}>
      <motion.div
        className="h-full rounded-full bg-primary"
        initial={{ width: "0%" }}
        animate={{ width: `${progress}%` }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      />
    </div>
  )
}

function EditorLine({
  line,
  number,
  isRead,
  isReading,
}: {
  line: (typeof LATEX_LINES)[0]
  number: number
  isRead: boolean
  isReading: boolean
}) {
  return (
    <div
      className="flex items-center gap-3 relative"
      style={{ height: "24px", paddingLeft: "12px", paddingRight: "12px" }}
    >
      {isReading && (
        <motion.div
          className="absolute inset-0"
          style={{
            background: "linear-gradient(90deg, rgba(71,161,65,0.06) 0%, rgba(71,161,65,0.03) 100%)",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        />
      )}
      <span
        className="text-right font-mono select-none flex-shrink-0 relative z-10 transition-colors duration-300 text-muted-foreground"
        style={{
          fontSize: "11px",
          color: isRead ? "#47a141" : isReading ? "#47a141" : undefined,
          width: "20px",
        }}
      >
        {number}
      </span>
      <div className="relative z-10 flex-1">
        <motion.div
          className={`rounded-sm ${
            isRead || isReading || line.accent ? '' : 'bg-muted'
          }`}
          animate={{
            backgroundColor: isRead
              ? "rgba(71,161,65,0.15)"
              : isReading
                ? "rgba(71,161,65,0.10)"
                : line.accent
                  ? "rgba(71,161,65,0.07)"
                  : undefined
          }}
          
          transition={{ duration: 0.3 }}
          style={{ width: line.width, height: "10px" }}
        />
      </div>
      <AnimatePresence>
        {isRead && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 25 }}
            className="flex-shrink-0 relative z-10"
          >
            <Eye className="w-3 h-3" style={{ color: "rgba(71,161,65,0.4)" }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SectionCard({
  section,
  isActive,
  isComplete,
}: {
  section: (typeof SECTIONS)[0]
  isActive: boolean
  isComplete: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
      className="rounded-lg px-3 py-2 flex items-center gap-2 bg-card/40 backdrop-blur-sm border border-border/20"
      style={{
        borderLeft: isActive || isComplete ? "2px solid #47a141" : "2px solid transparent",
      }}
    >
      <div
        className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: isComplete ? "rgba(71,161,65,0.2)" : "rgba(71,161,65,0.08)" }}
      >
        {isActive ? (
          <motion.div
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <BookOpen className="w-3 h-3" style={{ color: "#47a141" }} />
          </motion.div>
        ) : (
          <BookOpen className="w-3 h-3" style={{ color: isComplete ? "#47a141" : "#3a4250" }} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-foreground/80" style={{ color: isActive || isComplete ? undefined : undefined }}>
          {section.label}
        </p>
        <p className="text-muted-foreground" style={{ fontSize: "10px", color: isActive ? "#47a141" : isComplete ? "rgba(71,161,65,0.5)" : undefined }}>
          {isActive ? "Reading..." : isComplete ? "Parsed" : "Pending"}
        </p>
      </div>
      {isComplete && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 20 }}
          className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: "rgba(71,161,65,0.15)" }}
        >
          <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
            <path d="M1.5 4L3.2 5.7L6.5 2.3" stroke="#47a141" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </motion.div>
      )}
    </motion.div>
  )
}

export default function AIReadingDemo({ isActive = true, onComplete }: AIReadingDemoProps) {
  const [phase, setPhase] = useState<Phase>("idle")
  const [currentSectionIndex, setCurrentSectionIndex] = useState(-1)
  const [currentLineInSection, setCurrentLineInSection] = useState(0)
  const [readLines, setReadLines] = useState<Set<number>>(new Set())
  const [completedSections, setCompletedSections] = useState<Set<number>>(new Set())
  const [showSummary, setShowSummary] = useState(false)
  const [cycleKey, setCycleKey] = useState(0)
  const [reportedComplete, setReportedComplete] = useState(false)

  const readingLine =
    phase === "reading" && currentSectionIndex >= 0 && currentSectionIndex < SECTIONS.length
      ? SECTIONS[currentSectionIndex].lines[currentLineInSection]
      : -1

  const progress =
    phase === "done" ? 100 : Math.round((readLines.size / LATEX_LINES.length) * 100)

  const resetAll = useCallback(() => {
    setPhase("idle")
    setCurrentSectionIndex(-1)
    setCurrentLineInSection(0)
    setReadLines(new Set())
    setCompletedSections(new Set())
    setShowSummary(false)
    setReportedComplete(false)
    setCycleKey((k) => k + 1)
  }, [])

  useEffect(() => {
    if (!isActive) return
    resetAll()
  }, [isActive, resetAll])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "idle") return
    const t = setTimeout(() => {
      setPhase("reading")
      setCurrentSectionIndex(0)
      setCurrentLineInSection(0)
    }, 700)
    return () => clearTimeout(t)
  }, [isActive, phase, cycleKey])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "reading" || currentSectionIndex < 0) return
    if (currentSectionIndex >= SECTIONS.length) {
      const t = setTimeout(() => setPhase("summarizing"), 300)
      return () => clearTimeout(t)
    }
    const section = SECTIONS[currentSectionIndex]
    if (currentLineInSection >= section.lines.length) {
      setCompletedSections((p) => new Set(p).add(currentSectionIndex))
      const t = setTimeout(() => {
        setCurrentSectionIndex((p) => p + 1)
        setCurrentLineInSection(0)
      }, 350)
      return () => clearTimeout(t)
    }
    const lineIdx = section.lines[currentLineInSection]
    const t = setTimeout(() => {
      setReadLines((p) => new Set(p).add(lineIdx))
      setCurrentLineInSection((p) => p + 1)
    }, 280)
    return () => clearTimeout(t)
  }, [isActive, phase, currentSectionIndex, currentLineInSection])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "summarizing") return
    const t = setTimeout(() => {
      setPhase("done")
      setShowSummary(true)
    }, 500)
    return () => clearTimeout(t)
  }, [isActive, phase])

  useEffect(() => {
    if (!isActive) return
    if (phase !== "done") return
    if (reportedComplete) return
    setReportedComplete(true)
    onComplete?.()
  }, [isActive, phase, reportedComplete, onComplete])

  return (
    <div className="w-full mx-auto" key={cycleKey}>
      <div
        className="rounded-xl overflow-hidden border border-border/50 bg-card/60 backdrop-blur-sm"
        style={{
          boxShadow: "0 0 0 1px rgba(71,161,65,0.08), 0 25px 60px -12px rgba(0,0,0,0.5)",
        }}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between px-4 bg-card/80 backdrop-blur-sm"
          style={{ height: "40px" }}
        >
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="rounded-full" style={{ width: 10, height: 10, backgroundColor: "rgba(255,95,87,0.7)" }} />
              <div className="rounded-full" style={{ width: 10, height: 10, backgroundColor: "rgba(254,188,46,0.7)" }} />
              <div className="rounded-full" style={{ width: 10, height: 10, backgroundColor: "rgba(40,200,64,0.7)" }} />
            </div>
            <div className="flex items-center gap-1.5 ml-3">
              <FileText className="w-3 h-3 text-muted-foreground" />
              <span className="font-mono text-muted-foreground" style={{ fontSize: "11px" }}>
                main.tex
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AnimatePresence mode="wait">
              {phase === "reading" && (
                <motion.div
                  key="reading-badge"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center gap-1.5 rounded-full px-2.5 py-1 bg-primary/10 border border-primary/30"
                >
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <Eye className="w-3 h-3" style={{ color: "#47a141" }} />
                  </motion.div>
                  <span className="font-medium text-primary" style={{ fontSize: "10px" }}>
                    Reading
                  </span>
                </motion.div>
              )}
              {showSummary && (
                <motion.div
                  key="done-badge"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
                  className="flex items-center gap-1.5 rounded-full px-2.5 py-1 bg-primary/15 border border-primary/30"
                >
                  <Bot className="w-3 h-3" style={{ color: "#47a141" }} />
                  <span className="font-medium text-primary" style={{ fontSize: "10px" }}>
                    Document Parsed
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Progress bar */}
        <div className="bg-card/80 backdrop-blur-sm px-4 pb-1">
          <ProgressBar progress={progress} />
        </div>

        {/* Panels */}
        <div className="flex" style={{ height: "230px" }}>
          {/* Editor */}
          <div className="flex-1 py-1.5 relative overflow-hidden bg-card/50">
            {LATEX_LINES.map((line, i) => (
              <EditorLine
                key={i}
                line={line}
                number={i + 1}
                isRead={readLines.has(i)}
                isReading={readingLine === i}
              />
            ))}
          </div>

          {/* Divider */}
          <div className="w-px bg-border/50" />

          {/* Sections sidebar */}
          <div
            className="flex flex-col overflow-hidden bg-card/60"
            style={{ width: "180px", padding: "6px" }}
          >
            <div className="flex items-center gap-1.5 mb-2 flex-shrink-0">
              <Bot className="w-3.5 h-3.5 text-primary" />
              <span className="font-medium tracking-wide uppercase text-muted-foreground" style={{ fontSize: "10px" }}>
                Document Parser
              </span>
              <span className="ml-auto font-mono text-muted-foreground" style={{ fontSize: "10px" }}>
                {progress}%
              </span>
            </div>

            <div className="flex-1 flex flex-col gap-1">
              {SECTIONS.map((section, i) => {
                const isVisible = currentSectionIndex >= i || completedSections.has(i)
                if (!isVisible && phase !== "done") return <div key={i} />
                return (
                  <SectionCard
                    key={`${cycleKey}-${i}`}
                    section={section}
                    isActive={currentSectionIndex === i && phase === "reading"}
                    isComplete={completedSections.has(i) || phase === "done"}
                  />
                )
              })}

              <AnimatePresence>
                {showSummary && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.15 }}
                    className="rounded-lg px-2 py-1.5 mt-auto bg-primary/6 border border-primary/20"
                  >
                    <p className="text-xs font-medium mb-1 text-primary">
                      Summary
                    </p>
                    <p className="text-muted-foreground" style={{ fontSize: "9px", lineHeight: "1.4" }}>
                      8 lines parsed, structure validated and ready for review.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
