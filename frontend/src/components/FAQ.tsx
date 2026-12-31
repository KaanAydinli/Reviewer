"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const faqs = [
  {
    question: "How does the AI review process work?",
    answer:
      "Our AI model connects securely to your paper. Once a review is requested, it acts as an automated reviewer, scanning your document and leaving constructive comments directly in the review panel.",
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
    <div className="w-full max-w-3xl mx-auto px-6">
      <div className="text-center mb-12">
        <h2 className="text-3xl font-semibold tracking-tight text-foreground mb-3">
          Frequently Asked Questions
        </h2>
        <p className="text-muted-foreground text-base">
          Common questions about Reviewer and how it works with your lab.
        </p>
      </div>

      <div className="divide-y divide-border border-y border-border">
        {faqs.map((faq, idx) => (
          <div key={idx}>
            <button
              onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
              className="w-full py-5 flex items-center justify-between text-left focus:outline-none gap-4"
            >
              <span className="font-medium text-foreground text-base">
                {faq.question}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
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
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="pb-5 text-sm text-muted-foreground leading-relaxed">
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
