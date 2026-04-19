"use client"

import { useEffect, useState } from "react"
import { apiUrl } from "@/lib/api"

type Notification = {
  id: string
  type: string
  message: string
  created_at: string
  is_read: boolean
}

export default function NotificationPanel({
  onClose,
}: {
  onClose: () => void
}) {

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(apiUrl("/notifications/1"))
      .then((res) => res.json())
      .then((data) => {
        setNotifications(data)
        setLoading(false)
      })
      .catch((err) => {
        console.error("Notification fetch error:", err)
        setLoading(false)
      })
  }, [])

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40 transition"
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-[380px] bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl z-50 flex flex-col transition">

        {/* Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="font-semibold text-neutral-900 dark:text-white">
            Notifications
          </h3>

          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-800 dark:hover:text-white transition"
          >
            ✕
          </button>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">

          {loading && (
            <p className="text-sm text-neutral-400">
              Loading notifications...
            </p>
          )}

          {!loading && notifications.length === 0 && (
            <p className="text-sm text-neutral-400">
              No notifications
            </p>
          )}

          {notifications.map((n) => (
            <div
              key={n.id}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 transition cursor-pointer"
            >

              <div className="flex justify-between items-start">

                <p className="text-sm font-medium text-neutral-900 dark:text-white">

                  {n.type === "deadline" && "⏰ Deadline"}
                  {n.type === "chat" && "💬 Chat"}
                  {n.type === "task" && "📌 Task"}
                  {n.type === "paper" && "📄 Paper"}

                </p>

                <span className="text-xs text-neutral-400">
                  {new Date(n.created_at).toLocaleTimeString()}
                </span>

              </div>

              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
                {n.message}
              </p>

            </div>
          ))}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800">

          <button className="w-full text-sm text-blue-600 hover:underline transition">
            View all notifications
          </button>

        </div>
      </div>
    </>
  )
}
