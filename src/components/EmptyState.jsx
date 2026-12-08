import EmptyArt from './EmptyArt.jsx'

export default function EmptyState({ icon = '📭', title, description }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-2xl border-2 border-dashed border-navy-200 dark:border-navy-700 bg-white/60 dark:bg-navy-900/60">
      <EmptyArt icon={icon} />
      <div className="font-semibold text-navy-700 dark:text-navy-200 mt-2">{title}</div>
      {description && <p className="text-sm text-navy-400 dark:text-navy-500 mt-1 max-w-sm">{description}</p>}
    </div>
  )
}
