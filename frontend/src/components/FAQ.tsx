"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const faqs = [
  {
    question: "How does the AI integration with Overleaf work?",
    answer:
      "Our AI model connects securely to your Overleaf project. Once a review is requested, it acts as an automated reviewer, scanning your LaTeX source code and leaving constructive comments directly in your document's review panel.",
  },
  {
    question: "Can I manage multiple lab groups?",
    answer:
      "Yes, hosts can create up to 2 distinct lab groups simultaneously. You can manage separate rosters of reviewers, track independent deadlines, and generate unique join links or promo codes for each lab.",
  },
  {
    question: "Is my unpublished research secure?",
    answer:
      "Security is our top priority. We employ enterprise-grade encryption for all data in transit and at rest. Your unpublished manuscripts are never stored permanently, nor are they used to train our AI models.",
  },
  {
    question: "How are reviewers assigned?",
    answer:
      "Hosts can manually assign papers to specific reviewers, or use our smart recommendation engine to assign them based on reviewer availability and past performance ratings.",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="w-full max-w-3xl mx-auto py-16 px-6">
      <div className="text-center mb-12">
        <h2 className="text-3xl font-bold tracking-tight text-foreground mb-4">
          Frequently Asked Questions
        </h2>
        <p className="text-muted-foreground text-lg">
          Everything you need to know about the platform.
        </p>
      </div>

      <div className="space-y-4 min-h-[500px]">
        {faqs.map((faq, idx) => (
          <div
            key={idx}
            className="glass transition-colors rounded-2xl overflow-hidden"
          >
            <button
              onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
              className="w-full px-6 py-5 flex items-center justify-between text-left focus:outline-none"
            >
              <span className="font-semibold text-foreground text-lg">
                {faq.question}
              </span>
              <ChevronDown
                className={`w-5 h-5 text-muted-foreground transition-transform duration-300 ${
                  openIndex === idx ? "rotate-180" : ""
                }`}
              />
            </button>
            <AnimatePresence>
              {openIndex === idx && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                >
                  <div className="px-6 pb-5 text-muted-foreground leading-relaxed">
                    {faq.answer}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}
