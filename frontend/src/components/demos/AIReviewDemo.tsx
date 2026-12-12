"use client"

import { useEffect, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Bot, Check, FileText } from "lucide-react"

const LATEX_LINES = [
  { width: "45%", accent: true },
  { width: "60%", accent: false },
  { width: "35%", accent: true },
  { width: "80%", accent: false },
  { width: "55%", accent: false },
  { width: "90%", accent: false },
  { width: "100%", accent: false },
  { width: "70%", accent: true },
]

const LINE_NUMBERS = LATEX_LINES.map((_, i) => i + 1)

const REVIEW_COMMENTS = [
  {
    line: 2,
    text: "Consider adding a more descriptive title that includes your key methodology for better discoverability.",
  },
  
]

function TypewriterText({
  text,
  onComplete,
}: {
  text: string
  onComplete?: () => void
}) {
  const [displayed, setDisplayed] = useState("")
  const [done, setDone] = useState(false)

  useEffect(() => {
    setDisplayed("")
    setDone(false)
    let i = 0
    const interval = setInterval(() => {
      i++
      setDisplayed(text.slice(0, i))
      if (i >= text.length) {
        clearInterval(interval)
        setDone(true)
        onComplete?.()
      }
    }, 18)
    return () => clearInterval(interval)
  }, [text, onComplete])

  return (
    <span>
      {displayed}
      {!done && (
        <motion.span
          className="inline-block w-[2px] h-3.5 ml-0.5 bg-[#47a141] align-middle"
          animate={{ opacity: [1, 0] }}
          transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
        />
      )}
    </span>
  )
}

function CommentCard({
  comment,
  isTyping,
  onTypingComplete,
}: {
  comment: (typeof REVIEW_COMMENTS)[0]
  isTyping: boolean
  onTypingComplete: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 12, scale: 0.97 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
      className="rounded-lg bg-card/60 backdrop-blur-sm p-2.5 mb-2 last:mb-0 flex-shrink-0 border border-border/30"
      style={{ borderLeft: "2px solid #4178c0" }}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
          <Bot className="w-3 h-3 text-primary" />
        </div>
        <span className="text-xs font-medium text-foreground">Re<span className="text-primary">viewer</span></span>
        <span className="text-muted-foreground ml-auto" style={{ fontSize: "10px" }}>
          Line {comment.line}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-foreground/70">
        {isTyping ? (
          <TypewriterText text={comment.text} onComplete={onTypingComplete} />
        ) : (
          comment.text
        )}
      </p>
    </motion.div>
  )
}

function EditorLine({
  line,
  number,
  highlighted,
  index,
}: {
  line: (typeof LATEX_LINES)[0]
  number: number
  highlighted: boolean
  index: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay: index * 0.06 }}
      className="flex items-center gap-3 py-1 px-3 relative"
    >
      <AnimatePresence>
        {highlighted && (
          <motion.div
            layoutId={`highlight-${number}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-[#47a141]/[0.07] rounded-sm"
          />
        )}
      </AnimatePresence>
      <span className="text-muted-foreground w-5 text-right font-mono select-none flex-shrink-0 relative z-10" style={{ fontSize: "11px" }}>
        {number}
      </span>
      <div className="relative z-10 flex-1">
        <div
          className="h-[10px] rounded-sm bg-muted"
          style={{
            width: line.width,
          }}
        />
      </div>
      {highlighted && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="w-1.5 h-1.5 rounded-full bg-[#47a141] flex-shrink-0 relative z-10"
        />
      )}
    </motion.div>
  )
}

type AIReviewDemoProps = {
  isActive?: boolean
  onComplete?: () => void
}

export default function AIReviewDemo({ isActive = true, onComplete }: AIReviewDemoProps) {
  const [visibleComments, setVisibleComments] = useState<number[]>([])
  const [showBadge, setShowBadge] = useState(false)
  const [animationKey, setAnimationKey] = useState(0)
  const [currentTypingDone, setCurrentTypingDone] = useState(false)
  const [reportedComplete, setReportedComplete] = useState(false)

  const highlightedLines = visibleComments.map((i) => REVIEW_COMMENTS[i].line)

  const showNextComment = useCallback(() => {
    setVisibleComments((prev) => {
      const next = prev.length
      if (next < REVIEW_COMMENTS.length) {
        setCurrentTypingDone(false)
        return [...prev, next]
      }
      return prev
    })
  }, [])

  const handleTypingComplete = useCallback(() => {
    setCurrentTypingDone(true)
  }, [])

  useEffect(() => {
    if (!isActive) return
    setVisibleComments([])
    setShowBadge(false)
    setCurrentTypingDone(false)
    setReportedComplete(false)
    setAnimationKey((k) => k + 1)
  }, [isActive])

  useEffect(() => {
    if (!isActive) return
    const startTimer = setTimeout(() => {
      setVisibleComments([0])
      setCurrentTypingDone(false)
    }, 800)
    return () => clearTimeout(startTimer)
  }, [isActive, animationKey])

  useEffect(() => {
    if (!isActive) return
    if (!currentTypingDone) return
    const currentCount = visibleComments.length
    if (currentCount < REVIEW_COMMENTS.length) {
      const timer = setTimeout(() => showNextComment(), 400)
      return () => clearTimeout(timer)
    } else {
      const timer = setTimeout(() => setShowBadge(true), 500)
      return () => clearTimeout(timer)
    }
  }, [isActive, currentTypingDone, visibleComments.length, showNextComment])

  useEffect(() => {
    if (!isActive) return
    if (!showBadge) return
    if (reportedComplete) return
    setReportedComplete(true)
    onComplete?.()
  }, [isActive, showBadge, reportedComplete, onComplete])

  return (
    <div className="w-full mx-auto" key={animationKey}>
      <div
        className="rounded-xl overflow-hidden border border-border/50 bg-card/60 backdrop-blur-sm"
        style={{
          boxShadow:
            "0 0 0 1px rgba(71,161,65,0.10), 0 25px 60px -12px rgba(0,0,0,0.55)",
        }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-card/80 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]/70" />
            </div>
            <div className="flex items-center gap-1.5 ml-3">
              <FileText className="w-3 h-3 text-muted-foreground" />
              <span className="text-muted-foreground font-mono" style={{ fontSize: "11px" }}>
                main.tex
              </span>
            </div>
          </div>

          <AnimatePresence>
            {showBadge && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                className="flex items-center gap-1.5 bg-primary/15 rounded-full px-2.5 py-1 border border-primary/30"
              >
                <Check className="w-3 h-3 text-primary" />
                <span className="text-primary font-medium" style={{ fontSize: "10px" }}>
                  Review Complete
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Main panels */}
        <div className="flex">
          {/* Editor panel */}
          <div className="flex-1 bg-card/50 py-1.5">
            {LATEX_LINES.map((line, i) => (
              <EditorLine
                key={i}
                line={line}
                number={LINE_NUMBERS[i]}
                highlighted={highlightedLines.includes(LINE_NUMBERS[i])}
                index={i}
              />
            ))}
          </div>

          {/* Divider */}
          <div className="w-px bg-border/50" />

          {/* Comments panel — fixed height, no growth */}
          <div className="w-[220px] bg-card/60 p-2 flex flex-col" style={{ height: "230px" }}>
            <div className="flex items-center gap-1.5 mb-1.5 flex-shrink-0">
              <Bot className="w-3.5 h-3.5 text-primary" />
              <span className="text-muted-foreground font-medium tracking-wide uppercase" style={{ fontSize: "11px" }}>
                AI Review
              </span>
              {visibleComments.length > 0 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="ml-auto bg-muted text-muted-foreground rounded-full px-1.5 py-0.5"
                  style={{ fontSize: "10px" }}
                >
                  {visibleComments.length}/{REVIEW_COMMENTS.length}
                </motion.span>
              )}
            </div>

            {/* Fixed container — comments render inside, no layout shift */}
            <div className="flex-1 overflow-hidden flex flex-col justify-start">
              <AnimatePresence>
                {visibleComments.map((commentIndex) => (
                  // Only the latest visible comment should type.
                  <CommentCard
                    key={commentIndex}
                    comment={REVIEW_COMMENTS[commentIndex]}
                    isTyping={
                      commentIndex === visibleComments[visibleComments.length - 1]
                    }
                    onTypingComplete={
                      commentIndex === visibleComments[visibleComments.length - 1]
                        ? handleTypingComplete
                        : () => {}
                    }
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
