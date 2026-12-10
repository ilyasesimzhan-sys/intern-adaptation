import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store/StoreContext.jsx'
import { visibleGroups } from '../lib/roles'
import { trainingPeriod, formatDate } from '../lib/date'
import { downloadPeriodReport, groupInPeriod } from '../lib/periodReport'
import { downloadRegionDeptReport } from '../lib/regionDeptReport'
import { compareGroupsFresh } from '../lib/groupOrder'
import Avatar from './Avatar.jsx'
import { useI18n } from '../i18n/I18nContext.jsx'

const ALL = ''

// Цвета карточек групп в предпросмотре — по кругу, чтобы список не сливался.
const CARD_COLORS = [
  'border-l-sky-500',
  'border-l-violet-500',
  'border-l-success-500',
  'border-l-warning-500',
  'border-l-rose-500',
  'border-l-teal-500',
]

const SHEETS = [
  { icon: '🗂', label: 'Сводка по группам', tone: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' },
  { icon: '👤', label: 'Сводка по тренерам', tone: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' },
  { icon: '🎓', label: 'Стажёры: посещаемость, ДЗ, экзамен', tone: 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500' },
  { icon: '📅', label: 'Посещаемость и ДЗ по занятиям', tone: 'bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500' },
  { icon: '🔑', label: 'Учётки iSpring и Qbox: кому созданы, кому нет', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' },
]

// Второй файл — «Регионы и подразделения».
const GEO_SHEETS = [
  { icon: '📈', label: 'Итоги: сколько прошли обучение', tone: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300' },
  { icon: '🗺', label: 'По регионам', tone: 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300' },
  { icon: '🏙', label: 'По городам и районам (по регионам)', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' },
  { icon: '🏢', label: 'По подразделениям', tone: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' },
  { icon: '🔀', label: 'Регион × подразделение', tone: 'bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500' },
  { icon: '🎓', label: 'Каждый стажёр: регион, подразделение, итог', tone: 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500' },
]

function ymd(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Быстрый выбор периода — просто заполняет поля «с» и «по».
function presetRange(key) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  if (key === 'month') return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))]
  if (key === 'prevMonth') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))]
  if (key === 'quarter') {
    const q = Math.floor(m / 3) * 3
    return [ymd(new Date(y, q, 1)), ymd(new Date(y, q + 3, 0))]
  }
  if (key === 'year') return [ymd(new Date(y, 0, 1)), ymd(new Date(y, 11, 31))]
  return ['', '']
}

const PRESETS = [
  { key: 'month', label: 'Этот месяц' },
  { key: 'prevMonth', label: 'Прошлый месяц' },
  { key: 'quarter', label: 'Этот квартал' },
  { key: 'year', label: 'Этот год' },
  { key: 'all', label: 'Всё время' },
]

function HeroTile({ icon, label, value, accent }) {
  return (
    <div className="rounded-xl bg-white/10 backdrop-blur-sm p-3 border border-white/10">
      <div className="flex items-center gap-2 text-xs text-white/75">
        <span className={'w-6 h-6 rounded-lg grid place-items-center text-sm ' + accent}>{icon}</span>
        {label}
      </div>
      <div className="mt-1.5 text-xl sm:text-2xl font-bold font-display truncate">{value}</div>
    </div>
  )
}

function StepCard({ n, title, color, children }) {
  return (
    <div className="rounded-2xl border border-navy-100 dark:border-navy-800 bg-white dark:bg-navy-900 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className={'w-7 h-7 rounded-full grid place-items-center text-sm font-bold text-white ' + color}>{n}</span>
        <h3 className="font-semibold">{title}</h3>
      </div>
      {children}
    </div>
  )
}

function Pill({ active, onClick, children, activeClass = 'bg-sky-500 text-white border-sky-500' }) {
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

export default function ReportsPanel() {
  const { t } = useI18n()
  const { data, currentTrainer, archiveLoaded, requestArchive } = useStore()
  const [trainerId, setTrainerId] = useState(ALL)
  const [mode, setMode] = useState('period') // 'period' | 'group'
  const [groupId, setGroupId] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [withArchive, setWithArchive] = useState(true)
  // Стажёры архивных групп загружаются отдельно — до этого отчёт по ним был бы пустым.
  const loading = withArchive && !archiveLoaded

  useEffect(() => {
    if (withArchive) requestArchive()
  }, [withArchive, requestArchive])

  const available = visibleGroups(data.groups, currentTrainer)
  // Тренеры, у которых есть группы.
  const trainers = data.trainers.filter((tr) => available.some((g) => g.ownerId === tr.id))

  const groupChoices = available
    .filter((g) => !trainerId || g.ownerId === trainerId)
    .filter((g) => withArchive || !g.archived)
    .sort(compareGroupsFresh)

  const selected =
    mode === 'group'
      ? groupChoices.filter((g) => groupId && g.id === groupId)
      : groupChoices.filter((g) => groupInPeriod(g, from, to))

  const internsByGroup = useMemo(() => {
    const map = {}
    for (const i of data.interns) map[i.groupId] = (map[i.groupId] || 0) + 1
    return map
  }, [data.interns])
  const internCount = selected.reduce((sum, g) => sum + (internsByGroup[g.id] || 0), 0)
  const trainerCount = new Set(selected.map((g) => g.ownerId)).size
  const trainerName = (id) => data.trainers.find((tr) => tr.id === id)?.name || ''

  function changeTrainer(id) {
    setTrainerId(id)
    setGroupId(ALL)
  }

  function changeMode(next) {
    setMode(next)
    if (next === 'period') setGroupId(ALL)
  }

  function applyPreset(key) {
    const [f, tt] = presetRange(key)
    setFrom(f)
    setTo(tt)
  }

  const activePreset = PRESETS.find((p) => {
    const [f, tt] = presetRange(p.key)
    return f === from && tt === to
  })?.key

  const periodLabel =
    mode === 'group'
      ? selected[0]
        ? trainingPeriod(selected[0].lessons) || '—'
        : '—'
      : from || to
        ? `${from ? formatDate(from) : '…'} — ${to ? formatDate(to) : '…'}`
        : t('Всё время')

  // Название идёт в имя Excel-файла (отчёт на русском), поэтому не переводится.
  function download() {
    const title =
      mode === 'group'
        ? selected[0]?.name || 'группа'
        : trainerId
          ? trainerName(trainerId) || 'тренер'
          : 'все тренеры'
    const period = mode === 'group' ? { from: '', to: '' } : { from, to }
    downloadPeriodReport(selected, data.interns, data.trainers, { title, ...period })
  }

  function downloadGeo() {
    const title = mode === 'group' ? selected[0]?.name || 'группа' : trainerId ? trainerName(trainerId) || 'тренер' : 'все тренеры'
    downloadRegionDeptReport(selected, data.interns, data.trainers, {
      title,
      scopeText: trainerId ? trainerName(trainerId) : 'Все тренеры',
      periodText: mode === 'group' ? `${selected[0]?.name || ''} (${periodLabel})` : from || to ? periodLabel : 'Всё время',
    })
  }

  return (
    <div className="space-y-5">
      {/* Шапка со сводкой — что попадёт в файл */}
      <div className="relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white bg-gradient-to-br from-emerald-700 via-teal-600 to-sky-500 shadow-lg">
        <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-white/10" />
        <div className="absolute right-24 -bottom-20 w-40 h-40 rounded-full bg-emerald-300/20" />
        <div className="relative space-y-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold font-display">📊 {t('Отчёты для руководства')}</h2>
            <p className="text-sm text-white/80 mt-1">
              {t('Выберите тренера, период или одну группу — и скачайте готовый Excel-файл.')}
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <HeroTile icon="🗂" accent="bg-sky-400/30" label={t('Групп в отчёте')} value={selected.length} />
            <HeroTile icon="🎓" accent="bg-success-500/40" label={t('Стажёров')} value={loading ? '…' : internCount} />
            <HeroTile icon="👤" accent="bg-violet-400/40" label={t('Тренеров')} value={trainerCount} />
            <HeroTile icon="📅" accent="bg-warning-500/40" label={t('Период')} value={<span className="text-base">{periodLabel}</span>} />
          </div>
          <button
            disabled={loading || selected.length === 0}
            onClick={download}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-white text-emerald-700 shadow hover:bg-emerald-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? t('Загрузка архива...') : t('⬇ Скачать отчёт в Excel')}
          </button>
          <button
            disabled={loading || selected.length === 0}
            onClick={downloadGeo}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-white/15 text-white border border-white/40 hover:bg-white/25 disabled:opacity-60 disabled:cursor-not-allowed transition-colors sm:ml-2 mt-2 sm:mt-0"
          >
            🗺 {t('Регионы и подразделения (Excel)')}
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <StepCard n="1" title={t('Чей отчёт')} color="bg-violet-500">
          <div className="flex flex-wrap gap-2">
            <Pill active={!trainerId} onClick={() => changeTrainer(ALL)} activeClass="bg-violet-500 text-white border-violet-500">
              👥 {t('Все тренеры')}
            </Pill>
            {trainers.map((tr) => (
              <Pill
                key={tr.id}
                active={trainerId === tr.id}
                onClick={() => changeTrainer(tr.id)}
                activeClass="bg-violet-500 text-white border-violet-500"
              >
                <Avatar src={tr.photo} name={tr.name} position={tr.photoPosition} size={20} />
                {tr.name}
              </Pill>
            ))}
          </div>
        </StepCard>

        <StepCard n="2" title={t('Что включить')} color="bg-sky-500">
          <div className="inline-flex p-1 rounded-2xl bg-navy-100/70 dark:bg-navy-800 gap-1">
            {[
              { key: 'period', icon: '📅', label: t('За период') },
              { key: 'group', icon: '🗂', label: t('Одна группа') },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => changeMode(m.key)}
                className={
                  'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ' +
                  (mode === m.key
                    ? 'bg-white text-navy-800 shadow-sm dark:bg-navy-950 dark:text-white'
                    : 'text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200')
                }
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>

          {mode === 'period' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <Pill key={p.key} active={activePreset === p.key} onClick={() => applyPreset(p.key)}>
                    {t(p.label)}
                  </Pill>
                ))}
              </div>
              <div className="grid gap-3 grid-cols-2">
                <div>
                  <label className="field-label">{t('Период с')}</label>
                  <input type="date" className="field-input" value={from} onChange={(e) => setFrom(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">{t('по')}</label>
                  <input type="date" className="field-input" value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-navy-400 dark:text-navy-500">
                {t('В отчёт попадают группы, у которых хотя бы одно занятие приходится на выбранный период. Если даты не выбраны — все группы.')}
              </p>
            </div>
          ) : (
            <div>
              <label className="field-label">{t('Группа')}</label>
              <select className="field-input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value={ALL}>{t('— выберите группу —')}</option>
                {groupChoices.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.archived ? ' ' + t('(архив)') : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm pt-1">
            <input type="checkbox" checked={withArchive} onChange={(e) => setWithArchive(e.target.checked)} className="w-4 h-4" />
            🗄 {t('Включая архивные группы')}
          </label>
        </StepCard>
      </div>

      <StepCard n="3" title={t('Что попадёт в файл')} color="bg-success-500">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-navy-500 dark:text-navy-400">⬇ {t('Отчёт в Excel')}</div>
          <div className="flex flex-wrap gap-2">
            {SHEETS.map((s) => (
              <span key={s.label} className={'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ' + s.tone}>
                {s.icon} {t(s.label)}
              </span>
            ))}
          </div>
          <div className="text-xs font-semibold text-navy-500 dark:text-navy-400 pt-1">🗺 {t('Регионы и подразделения (Excel)')}</div>
          <div className="flex flex-wrap gap-2">
            {GEO_SHEETS.map((s) => (
              <span key={s.label} className={'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ' + s.tone}>
                {s.icon} {t(s.label)}
              </span>
            ))}
          </div>
          <p className="text-xs text-navy-400 dark:text-navy-500">
            {t('Данные на сегодня: количество и проценты стажёров, прошедших обучение, по регионам, городам и районам, подразделениям, плюс список по каждому стажёру.')}
          </p>
        </div>

        {selected.length === 0 ? (
          <div className="rounded-xl border border-dashed border-navy-200 dark:border-navy-700 p-6 text-center text-sm text-navy-400 dark:text-navy-500">
            {mode === 'group' ? t('Выберите группу, чтобы сформировать отчёт.') : t('За выбранный период групп нет.')}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 max-h-[420px] overflow-y-auto pr-1">
            {selected.map((g, idx) => {
              const period = trainingPeriod(g.lessons)
              return (
                <div
                  key={g.id}
                  className={
                    'rounded-xl border border-navy-100 dark:border-navy-800 border-l-4 bg-white dark:bg-navy-900 px-3 py-2.5 ' +
                    CARD_COLORS[idx % CARD_COLORS.length]
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm leading-snug">{g.name}</div>
                    {g.archived ? (
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-navy-100 text-navy-500 dark:bg-navy-800 dark:text-navy-400">
                        {t('архив')}
                      </span>
                    ) : (
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500">
                        {t('активна')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-navy-500 dark:text-navy-400">
                    <span>👤 {trainerName(g.ownerId) || '—'}</span>
                    <span>🎓 {loading && g.archived ? '…' : internsByGroup[g.id] || 0}</span>
                    {period && <span>📅 {period}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </StepCard>
    </div>
  )
}
