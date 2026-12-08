import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/I18nContext.jsx'

const LEVELS = {
  urgent: {
    label: 'Срочно',
    stripe: 'border-l-danger-500',
    chip: 'bg-danger-50 text-danger-600 dark:bg-danger-500/10 dark:text-danger-500',
    icon: 'bg-danger-50 dark:bg-danger-500/10',
    btn: 'bg-danger-500 hover:bg-danger-600 text-white',
  },
  today: {
    label: 'Сегодня',
    stripe: 'border-l-warning-500',
    chip: 'bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500',
    icon: 'bg-warning-50 dark:bg-warning-500/10',
    btn: 'bg-warning-500 hover:bg-warning-600 text-white',
  },
  soon: {
    label: 'Скоро',
    stripe: 'border-l-sky-500',
    chip: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
    icon: 'bg-sky-50 dark:bg-sky-500/10',
    btn: 'bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  },
  done: {
    label: 'Сделано',
    stripe: 'border-l-success-500',
    chip: 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500',
    icon: 'bg-success-50 dark:bg-success-500/10',
    btn: '',
  },
}

function TaskRow({ task }) {
  const { t } = useI18n()
  const lv = LEVELS[task.level]
  const done = task.level === 'done'
  return (
    <div
      className={
        'flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border border-l-4 border-navy-100 dark:border-navy-800 bg-white dark:bg-navy-900 px-3 py-2.5 transition-shadow hover:shadow-md ' +
        lv.stripe +
        (done ? ' opacity-70' : '')
      }
    >
      <span className={'w-10 h-10 shrink-0 rounded-xl grid place-items-center text-xl ' + lv.icon} aria-hidden>
        {done ? '✅' : task.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className={'text-sm font-semibold leading-snug ' + (done ? 'line-through decoration-success-500/60' : '')}>
          {t(task.text, task.params)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className={'px-2 py-0.5 rounded-full font-bold ' + lv.chip}>{t(lv.label)}</span>
          <span className="text-navy-500 dark:text-navy-400">🗂 {task.groupName}</span>
        </div>
      </div>
      {!done && (
        <Link
          to={'../' + task.to}
          className={'shrink-0 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ' + lv.btn}
        >
          {t(task.cta)} →
        </Link>
      )}
    </div>
  )
}

// Главный блок кабинета: дела тренера на сегодня, от срочных к будущим.
export default function TodayTasks({ tasks }) {
  const { t } = useI18n()
  const [showSoon, setShowSoon] = useState(false)
  const main = tasks.filter((x) => x.level === 'urgent' || x.level === 'today')
  const soon = tasks.filter((x) => x.level === 'soon')
  const done = tasks.filter((x) => x.level === 'done')
  const count = (lv) => tasks.filter((x) => x.level === lv).length

  return (
    <div className="rounded-2xl border border-navy-100 dark:border-navy-800 bg-white/80 dark:bg-navy-900/80 backdrop-blur-sm p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl grid place-items-center text-xl text-white bg-gradient-to-br from-success-500 to-sky-500 shadow-sm">
            ✓
          </span>
          <div>
            <h2 className="font-bold font-display text-lg leading-tight">{t('Что сделать сегодня')}</h2>
            <div className="text-sm text-navy-500 dark:text-navy-400">{t('Дела по вашим активным группам — нажмите, чтобы сразу перейти')}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {['urgent', 'today', 'soon', 'done'].map((lv) =>
            count(lv) > 0 ? (
              <span key={lv} className={'px-2.5 py-1 rounded-full text-xs font-bold ' + LEVELS[lv].chip}>
                {t(LEVELS[lv].label)}: {count(lv)}
              </span>
            ) : null,
          )}
        </div>
      </div>

      {main.length === 0 && done.length === 0 && (
        <div className="rounded-xl bg-gradient-to-r from-success-50 to-sky-50 dark:from-success-500/10 dark:to-sky-500/10 p-5 text-center">
          <div className="text-3xl" aria-hidden>
            🎉
          </div>
          <div className="font-semibold mt-1">{t('На сегодня всё сделано!')}</div>
          <div className="text-sm text-navy-500 dark:text-navy-400">{t('Срочных дел по вашим группам нет.')}</div>
        </div>
      )}

      {main.length === 0 && done.length > 0 && (
        <div className="rounded-xl bg-success-50 dark:bg-success-500/10 px-4 py-3 text-sm font-semibold text-success-600">
          🎉 {t('Все дела на сегодня выполнены!')}
        </div>
      )}

      {main.length > 0 && (
        <div className="space-y-2">
          {main.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      )}

      {soon.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowSoon((v) => !v)}
            className="text-sm font-semibold text-sky-700 dark:text-sky-300 hover:underline"
          >
            🔭 {t('Скоро')}: {soon.length} {showSoon ? '▴' : '▾'}
          </button>
          {showSoon && soon.map((task) => <TaskRow key={task.id} task={task} />)}
        </div>
      )}

      {done.length > 0 && (
        <div className="space-y-2">
          {done.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  )
}
