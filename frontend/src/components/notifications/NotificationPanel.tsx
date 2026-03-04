"use client"

export default function NotificationPanel({
  onClose,
}: {
  onClose: () => void
}) {
  const notifications = [
    {
      id: 1,
      title: "Mentioned in AI Ethics Paper",
      description: "Emma mentioned you in a comment.",
      time: "2h ago",
    },
    {
      id: 2,
      title: "Overleaf Compile Successful",
      description: "Your document compiled without errors.",
      time: "5h ago",
    },
    {
      id: 3,
      title: "New Member Joined",
      description: "Michael joined the lab.",
      time: "1d ago",
    },
  ]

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
          {notifications.map((n) => (
            <div
              key={n.id}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 transition cursor-pointer"
            >
              <div className="flex justify-between items-start">
                <p className="text-sm font-medium text-neutral-900 dark:text-white">
                  {n.title}
                </p>
                <span className="text-xs text-neutral-400">
                  {n.time}
                </span>
              </div>

              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
                {n.description}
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