"use client"

import { useMemo } from "react"
import { Check, Star, Trash2 } from "lucide-react"

type Notification = {
  id: string
  type: string
  message: string
  created_at: string
  is_read: boolean
  is_important?: boolean
}

export default function NotificationPanel({
  onClose,
  notifications,
  loading,
  onMarkRead,
  onDelete,
  onToggleImportant,
}: {
  onClose: () => void
  notifications: Notification[]
  loading: boolean
  onMarkRead: (notificationId: string) => void
  onDelete: (notificationId: string) => void
  onToggleImportant: (notificationId: string) => void
}) {
  const orderedNotifications = useMemo(
    () =>
      [...notifications].sort((a, b) => {
        if (a.is_important === b.is_important) return 0
        return a.is_important ? -1 : 1
      }),
    [notifications]
  )

  const unreadCount = notifications.filter((n) => !n.is_read).length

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
          <div>
            <h3 className="font-semibold text-neutral-900 dark:text-white">
              Notifications
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {unreadCount} unread
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-800 dark:hover:text-white transition"
            >
              ✕
            </button>
          </div>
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

          {orderedNotifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 transition ${
                n.is_read
                  ? "opacity-55 bg-neutral-50/60 dark:bg-neutral-900/40"
                  : "hover:bg-neutral-50 dark:hover:bg-neutral-900"
              }`}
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

              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => onMarkRead(n.id)}
                  disabled={n.is_read}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40"
                  title="Mark as read"
                >
                  <Check size={13} />
                  Read
                </button>

                <button
                  onClick={() => onToggleImportant(n.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition ${
                    n.is_important
                      ? "border-yellow-300 bg-yellow-50 text-yellow-700 dark:border-yellow-500/60 dark:bg-yellow-400/10 dark:text-yellow-300"
                      : "border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                  title="Toggle important"
                >
                  <Star size={13} fill={n.is_important ? "currentColor" : "none"} />
                  Important
                </button>

                <button
                  onClick={() => onDelete(n.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                  title="Delete notification"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>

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
