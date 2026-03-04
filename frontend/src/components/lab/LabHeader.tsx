export function LabHeader({ labId }: { labId: string }) {
  return (
    <div className="bg-white dark:bg-neutral-950 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-8 flex justify-between items-center transition">

      <div>
        <h1 className="text-3xl font-semibold text-neutral-900 dark:text-white">
          Bilsen AI Lab
        </h1>

        <p className="text-neutral-500 dark:text-neutral-400 mt-2">
          Leading research in artificial intelligence, machine learning, and computational linguistics.
        </p>

        {/* Stats */}
        <div className="flex gap-8 mt-6 text-sm">
          <div>
            <span className="text-xl font-semibold text-neutral-900 dark:text-white">
              24
            </span>
            <p className="text-neutral-500 dark:text-neutral-400">
              Papers
            </p>
          </div>

          <div>
            <span className="text-xl font-semibold text-neutral-900 dark:text-white">
              12
            </span>
            <p className="text-neutral-500 dark:text-neutral-400">
              Members
            </p>
          </div>

          <div>
            <span className="text-xl font-semibold text-neutral-900 dark:text-white">
              8
            </span>
            <p className="text-neutral-500 dark:text-neutral-400">
              Active Projects
            </p>
          </div>
        </div>

        {/* Only New Paper Button */}
        <div className="mt-6">
          <button className="bg-blue-600 text-white px-6 py-2 rounded-xl hover:bg-blue-700 transition shadow-sm">
            + New Paper
          </button>
        </div>
      </div>

      {/* Avatar */}
      <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold text-2xl shadow-lg">
        BA
      </div>
    </div>
  )
}