import EmptyArt from '../EmptyArt.jsx'

// Общие детали оформления разделов кабинета — чтобы все страницы выглядели в одном стиле
// (как «Список стажёров»): цветная шапка с плитками, карточки с цветным значком, переключатели, поиск.

export const HERO_GRADIENTS = {
  navy: 'from-navy-800 via-navy-600 to-sky-500',
  green: 'from-emerald-700 via-teal-600 to-sky-500',
  violet: 'from-violet-700 via-violet-500 to-sky-500',
  amber: 'from-amber-600 via-orange-500 to-rose-500',
  slate: 'from-navy-900 via-navy-700 to-navy-500',
  teal: 'from-teal-700 via-cyan-600 to-sky-500',
  rose: 'from-rose-600 via-pink-500 to-violet-500',
}

export function HeroTile({ icon, label, value, accent = 'bg-white/20' }) {
  return (
    <div className="rounded-xl bg-white/10 backdrop-blur-sm p-3 border border-white/10 min-w-0">
      <div className="flex items-center gap-2 text-xs text-white/75">
        <span className={'w-6 h-6 shrink-0 rounded-lg grid place-items-center text-sm ' + accent}>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 text-xl sm:text-2xl font-bold font-display truncate">{value}</div>
    </div>
  )
}

export function PageHero({ icon, title, subtitle, gradient = 'navy', tiles, children }) {
  return (
    <div
      className={
        'relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white bg-gradient-to-br shadow-lg ' +
        (HERO_GRADIENTS[gradient] || gradient)
      }
    >
      <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-white/10" aria-hidden />
      <div className="absolute right-24 -bottom-20 w-40 h-40 rounded-full bg-white/10" aria-hidden />
      <div className="relative space-y-4">
        <div className="flex items-start gap-3">
          {icon && (
            <span className="w-11 h-11 shrink-0 rounded-2xl bg-white/15 border border-white/20 grid place-items-center text-2xl">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold font-display leading-tight">{title}</h1>
            {subtitle && <p className="text-sm text-white/80 mt-1 max-w-3xl">{subtitle}</p>}
          </div>
        </div>
        {tiles?.length > 0 && (
          <div className={'grid gap-3 grid-cols-2 ' + (tiles.length >= 4 ? 'lg:grid-cols-4' : 'sm:grid-cols-3')}>
            {tiles.map((tile) => (
              <HeroTile key={tile.label} {...tile} />
            ))}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

// Карточка раздела: цветной значок + заголовок, справа — действия.
export function Panel({ icon, tone = 'bg-sky-500', title, sub, right, children, className = '', stripe }) {
  return (
    <div
      className={
        'rounded-2xl border border-navy-100 dark:border-navy-800 bg-white dark:bg-navy-900 p-4 sm:p-5 space-y-4 shadow-sm ' +
        (stripe ? 'border-l-4 ' + stripe + ' ' : '') +
        className
      }
    >
      {(title || right) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <span className={'w-9 h-9 shrink-0 rounded-xl grid place-items-center text-lg text-white shadow-sm ' + tone}>
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="font-semibold text-base sm:text-lg leading-snug">{title}</h2>
              {sub && <div className="text-sm text-navy-500 dark:text-navy-400 mt-0.5">{sub}</div>}
            </div>
          </div>
          {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
        </div>
      )}
      {children}
    </div>
  )
}

// Переключатель вкладок внутри раздела.
export function SegTabs({ value, onChange, items }) {
  return (
    <div className="inline-flex flex-wrap p-1 rounded-2xl bg-navy-100/70 dark:bg-navy-800 gap-1">
      {items.map((it) => {
        const active = value === it.key
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            className={
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ' +
              (active
                ? 'bg-white text-navy-800 shadow-sm dark:bg-navy-950 dark:text-white'
                : 'text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200')
            }
          >
            {it.icon && <span>{it.icon}</span>}
            <span>{it.label}</span>
            {it.count != null && (
              <span
                className={
                  'min-w-[22px] px-1.5 py-0.5 rounded-full text-[11px] ' +
                  (active ? 'bg-sky-500 text-white' : 'bg-navy-200/70 text-navy-600 dark:bg-navy-700 dark:text-navy-300')
                }
              >
                {it.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// Кнопка-«таблетка» для выбора (тренер, группа, период).
export function Pill({ active, onClick, children, activeClass = 'bg-sky-500 text-white border-sky-500' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ' +
        (active
          ? activeClass
          : 'bg-white text-navy-600 border-navy-200 hover:border-sky-300 hover:text-sky-700 dark:bg-navy-900 dark:text-navy-300 dark:border-navy-700 dark:hover:border-sky-500/50')
      }
    >
      {children}
    </button>
  )
}

export function SearchBox({ value, onChange, placeholder, className = 'max-w-xs' }) {
  return (
    <div className={'relative w-full ' + className}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400 pointer-events-none" aria-hidden>
        🔍
      </span>
      <input className="field-input !pl-9" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

// Пустое состояние: пунктирная рамка с картинкой.
export function EmptyNote({ icon = '🗂', children }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-navy-200 dark:border-navy-700 bg-white/60 dark:bg-navy-900/60 p-6 text-center">
      <EmptyArt icon={icon} size="sm" />
      <div className="mt-2 text-sm text-navy-500 dark:text-navy-400 max-w-md mx-auto">{children}</div>
    </div>
  )
}

// Мини-полоска прогресса «x из y».
export function MiniBar({ value, total, color = 'bg-success-500' }) {
  const pct = total ? Math.round((value / total) * 100) : 0
  return (
    <div className="h-1.5 rounded-full bg-navy-100 dark:bg-navy-800 overflow-hidden">
      <div className={'h-full rounded-full transition-all ' + color} style={{ width: pct + '%' }} />
    </div>
  )
}
