import { useEffect, useRef, useState } from 'react'
import { msg, useI18n } from '../i18n/I18nContext.jsx'

// Видео-инструкция для тренера в «Обзоре». Файл лежит в public/videos.
// Видео не скачивается, пока его не открыли (окно с плеером появляется только по кнопке).
const FILE = 'videos/trainer-guide-ru.mp4'
const DURATION = '5:10'
const HIDE_KEY = 'trainerVideoGuideHidden'

const POINTS = [
  { icon: '🗂', text: msg('Набор группы, анкеты и логины iSpring') },
  { icon: '🗝', text: msg('Доступ в Qbox: СДН и заявка') },
  { icon: '📝', text: msg('Занятия, посещаемость и итоговый экзамен') },
]

export default function TrainerVideoGuide() {
  const { t, lang } = useI18n()
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [open, setOpen] = useState(false)
  const videoRef = useRef(null)

  const setHide = (v) => {
    setHidden(v)
    try {
      localStorage.setItem(HIDE_KEY, v ? '1' : '0')
    } catch {
      /* без localStorage просто не запоминаем */
    }
  }

  useEffect(() => {
    if (!open) return
    videoRef.current?.play().catch(() => {})
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const player = open && (
    <div
      className="fixed inset-0 z-50 bg-navy-950/85 backdrop-blur-sm grid place-items-center p-3 sm:p-8 animate-fadein"
      onClick={() => setOpen(false)}
    >
      <div className="w-full max-w-6xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between text-white mb-2 gap-3">
          <div className="font-semibold text-sm sm:text-base truncate">🎬 {t('Видео-инструкция для тренера')}</div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="shrink-0 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center text-lg"
            aria-label={t('Закрыть')}
          >
            ×
          </button>
        </div>
        <video
          ref={videoRef}
          className="w-full aspect-video rounded-2xl bg-black shadow-2xl"
          src={import.meta.env.BASE_URL + FILE}
          controls
          playsInline
          preload="auto"
        />
      </div>
    </div>
  )

  if (hidden) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 px-3.5 py-2 text-sm font-semibold hover:bg-violet-100 dark:hover:bg-violet-500/20 transition-colors"
          >
            🎬 {t('Видео-инструкция')} · {DURATION}
          </button>
          <button
            type="button"
            onClick={() => setHide(false)}
            className="text-xs text-navy-400 hover:text-navy-700 dark:hover:text-navy-200 underline-offset-2 hover:underline"
          >
            {t('Развернуть')}
          </button>
        </div>
        {player}
      </>
    )
  }

  return (
    <>
      <section className="card !p-0 overflow-hidden">
        <div className="grid md:grid-cols-5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="group md:col-span-2 relative overflow-hidden bg-navy-950 aspect-video md:aspect-auto md:min-h-[200px] text-left"
            aria-label={t('Смотреть видео-инструкцию')}
          >
            <span className="absolute -left-12 -top-16 w-56 h-56 rounded-full bg-violet-500/50 blur-3xl animate-drift" />
            <span
              className="absolute -right-12 -bottom-20 w-64 h-64 rounded-full bg-sky-500/40 blur-3xl animate-drift"
              style={{ animationDelay: '-7s' }}
            />
            <span className="relative h-full flex flex-col items-center justify-center text-center px-6 py-6 text-white">
              <span className="relative grid place-items-center w-16 h-16 mb-3">
                <span className="absolute inset-0 rounded-full bg-white/20 animate-ping" />
                <span className="relative grid place-items-center w-full h-full rounded-full bg-white text-navy-800 shadow-2xl transition-transform group-hover:scale-110">
                  <svg viewBox="0 0 24 24" className="w-7 h-7 ml-1" fill="currentColor" aria-hidden="true">
                    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                  </svg>
                </span>
              </span>
              <span className="font-display font-extrabold text-lg leading-tight">{t('Как работать в кабинете тренера')}</span>
              <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium">
                ▶ {DURATION} · {t('на русском')}
              </span>
            </span>
          </button>

          <div className="md:col-span-3 p-5 sm:p-6 flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400 px-3 py-1 text-xs font-semibold">
                🎬 {t('Видео-инструкция')}
              </span>
              <button
                type="button"
                onClick={() => setHide(true)}
                className="text-xs text-navy-400 hover:text-navy-700 dark:hover:text-navy-200 underline-offset-2 hover:underline"
              >
                {t('Свернуть')}
              </button>
            </div>
            <h2 className="font-display font-extrabold text-xl mt-3">{t('Посмотрите, как вести группу на сайте')}</h2>
            <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
              {t('Весь путь группы — от набора до экзамена и архива — за пять минут.')}
            </p>
            <ul className="mt-4 grid xl:grid-cols-3 gap-2.5">
              {POINTS.map((p) => (
                <li key={p.text} className="flex items-start gap-2.5 text-sm">
                  <span className="w-8 h-8 shrink-0 rounded-xl bg-navy-50 dark:bg-navy-800 grid place-items-center">{p.icon}</span>
                  <span className="pt-0.5 leading-snug">{t(p.text)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <button type="button" onClick={() => setOpen(true)} className="btn-primary">
                ▶ {t('Смотреть')}
              </button>
              {lang === 'kk' && <span className="ml-3 text-xs text-navy-400">{t('Видео пока только на русском')}</span>}
            </div>
          </div>
        </div>
      </section>
      {player}
    </>
  )
}
