type PaperCardProps = {
  title: string;
  status: 'published' | 'reviewing' | 'draft';
  collaborators: string[];
  lastEdited: string;
  onClick?: () => void;
};

export function PaperCard({ title, status, collaborators, lastEdited, onClick }: PaperCardProps) {
  const statusColors = {
    published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
    reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  };

  return (
    <div
      onClick={onClick}
      className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 hover:shadow-lg dark:hover:shadow-black/30 hover:border-blue-300 dark:hover:border-blue-700 transition-all duration-200 cursor-pointer group"
    >
      <h3 className="text-lg font-medium text-neutral-900 dark:text-white leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
        {title}
      </h3>

      <div className="mt-4">
        <span className={`text-xs px-3 py-1 rounded-full font-medium ${statusColors[status]}`}>
          {status}
        </span>
      </div>

      <div className="mt-6 flex justify-between items-center text-sm">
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
        <span className="text-neutral-500 dark:text-neutral-400">{lastEdited}</span>
      </div>
    </div>
  );
}
