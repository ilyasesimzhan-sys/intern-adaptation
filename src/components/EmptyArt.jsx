// Картинка для пустых мест («Стажёров ещё нет», «В архиве пусто»…): мягкий цветной круг,
// большой значок, который чуть «парит», и рассыпанные вокруг звёздочки и точки.
export default function EmptyArt({ icon = '📭', size = 'md' }) {
  const box = size === 'sm' ? 'w-24 h-24' : 'w-32 h-32'
  const emoji = size === 'sm' ? 'text-4xl' : 'text-5xl'
  return (
    <div className={'relative mx-auto ' + box} aria-hidden="true">
      <svg viewBox="0 0 128 128" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="emptyart-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="100%" stopColor="#ddd6fe" />
          </linearGradient>
        </defs>
        <path
          d="M64 14c22 0 46 12 48 40s-14 56-46 58S14 96 14 66 42 14 64 14z"
          fill="url(#emptyart-g)"
          className="opacity-80 dark:opacity-25"
        />
        <ellipse cx="64" cy="104" rx="24" ry="4" className="fill-navy-900/10 dark:fill-white/10" />
        <circle cx="18" cy="30" r="3" fill="#f59e0b" />
        <circle cx="112" cy="40" r="2.5" fill="#ec4899" />
        <circle cx="106" cy="98" r="3" fill="#22c55e" />
        <circle cx="22" cy="92" r="2" fill="#1e9fe0" />
        <path d="M100 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#facc15" />
        <path d="M14 56l1.5 3.5 3.5 1.5-3.5 1.5L14 66l-1.5-3.5L9 61l3.5-1.5z" fill="#8b5cf6" />
      </svg>
      <div className={'absolute inset-0 grid place-items-center animate-float ' + emoji}>
        <span className="-mt-3 drop-shadow-sm">{icon}</span>
      </div>
    </div>
  )
}
