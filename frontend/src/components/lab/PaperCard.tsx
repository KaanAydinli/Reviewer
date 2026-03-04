type PaperCardProps = {
  title: string
  status: "published" | "review" | "draft"
  collaborators: string[]
  lastEdited: string
}

export function PaperCard({
  title,
  status,
  collaborators,
  lastEdited,
}: PaperCardProps) {
  const statusColors = {
    published:
      "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
    review:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
    draft:
      "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
  }

  return (
    <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 hover:shadow-lg dark:hover:shadow-black/30 transition-all duration-200 cursor-pointer">

      {/* Title */}
      <h3 className="text-lg font-medium text-neutral-900 dark:text-white leading-snug">
        {title}
      </h3>

      {/* Status Badge */}
      <div className="mt-4">
        <span
          className={`text-xs px-3 py-1 rounded-full font-medium ${statusColors[status]}`}
        >
          {status}
        </span>
      </div>

      {/* Footer */}
      <div className="mt-6 flex justify-between items-center text-sm">

        {/* Collaborators */}
        <div className="flex -space-x-2">
          {collaborators.slice(0, 3).map((name, i) => (
            <div
              key={i}
              className="w-8 h-8 rounded-full bg-neutral-200 dark:bg-neutral-800 border-2 border-white dark:border-neutral-950 flex items-center justify-center text-xs font-medium text-neutral-800 dark:text-white"
            >
              {name[0]}
            </div>
          ))}

          {collaborators.length > 3 && (
            <div className="w-8 h-8 rounded-full bg-neutral-300 dark:bg-neutral-700 border-2 border-white dark:border-neutral-950 flex items-center justify-center text-xs text-neutral-700 dark:text-neutral-200">
              +{collaborators.length - 3}
            </div>
          )}
        </div>

        {/* Last Edited */}
        <span className="text-neutral-500 dark:text-neutral-400">
          {lastEdited}
        </span>
      </div>
    </div>
  )
}