"use client"

import { useState } from "react"
import { apiUrl } from "@/lib/api"

interface MailPanelProps {
  onClose: () => void
}

export default function MailPanel({ onClose }: MailPanelProps) {
  const [to, setTo] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")

    const handleSend = async () => {
    try {
        const res = await fetch(apiUrl("/send-email"), {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            to,
            subject,
            message
        })
        });

        const data = await res.json();
        console.log(data);

        alert("Mail sent!");
        onClose();

    } catch (error) {
        console.error("Email error:", error);
        alert("Failed to send email");
    }
  };

  return (
    <div className="fixed right-0 top-0 h-full w-96 bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 shadow-xl p-6 flex flex-col gap-4"
      style={{ zIndex: 100 }}
    >

      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">Compose Mail</h2>
        <button
          onClick={onClose}
          className="text-sm text-neutral-500 hover:text-neutral-800"
        >
          Close
        </button>
      </div>

      {/* To */}
      <input
        placeholder="To"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="border rounded-lg px-3 py-2 bg-transparent"
      />

      {/* Subject */}
      <input
        placeholder="Subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        className="border rounded-lg px-3 py-2 bg-transparent"
      />

      {/* Message */}
      <textarea
        placeholder="Write your message..."
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className="border rounded-lg px-3 py-2 h-40 bg-transparent"
      />

      {/* Send */}
      <button
        onClick={handleSend}
        className="bg-black text-white rounded-lg py-2 hover:opacity-80 transition"
      >
        Send
      </button>
    </div>
  )
}
