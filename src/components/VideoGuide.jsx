import { useEffect, useRef, useState } from 'react'
import { msg, useI18n } from '../i18n/I18nContext.jsx'

// Видео-инструкция для руководителя на главной. Файлы лежат в public/videos.
// Пока не нажали «Смотреть», видео не скачивается (preload="none") — главная открывается так же быстро.
const VIDEOS = [
  { lang: 'ru', label: 'Русский', file: 'videos/guide-ru.mp4', duration: '1:25' },
  { lang: 'kk', label: 'Қазақша', file: 'videos/guide-kk.mp4', duration: '1:37' },
]

const POINTS = [
  { icon: '📝', text: msg('Как заполнить анкету стажёра — шаг за шагом') },
  { icon: '🔎', text: msg('Как найти своего стажёра на главной без пароля') },
  { icon: '📊', text: msg('Где смотреть посещаемость, задания и экзамен') },
]

export default function VideoGuide() {
  const { t, lang } = useI18n()
  const [videoLang, setVideoLang] = useState(lang === 'kk' ? 'kk' : 'ru')
  const [playing, setPlaying] = useState(false)
  const videoRef = useRef(null)
  const video = VIDEOS.find((v) => v.lang === videoLang)

  // Язык видео следует за языком интерфейса, пока видео не запущено.
  useEffect(() => {
    if (!playing) setVideoLang(lang === 'kk' ? 'kk' : 'ru')
  }, [lang]) // eslint-disable-line react-hooks/exhaustive-deps

  // Кнопка «Смотреть видео-инструкцию» в шапке главной сразу включает видео.
  useEffect(() => {
    const start = () => setPlaying(true)
    window.addEventListener('play-video-guide', start)
    return () => window.removeEventListener('play-video-guide', start)
  }, [])

  useEffect(() => {
    if (playing) videoRef.current?.play().catch(() => {})
  }, [playing, videoLang])

  return (
    <section id="video" className="scroll-mt-6 card !p-0 overflow-hidden">
      <div className="grid lg:grid-cols-5">
        <div className="lg:col-span-3 relative bg-navy-950 aspect-video lg:aspect-auto lg:min-h-[340px] xl:min-h-[460px]">
          {playing ? (
            <video
              key={video.file}
              ref={videoRef}
              className="absolute inset-0 w-full h-full bg-black"
              src={import.meta.env.BASE_URL + video.file}
              controls
              playsInline
              preload="auto"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="group absolute inset-0 w-full h-full overflow-hidden text-left"
              aria-label={t('Смотреть видео-инструкцию')}
            >
              <span className="absolute -left-16 -top-20 w-72 h-72 rounded-full bg-violet-500/50 blur-3xl animate-drift" />
              <span
                className="absolute -right-16 -bottom-24 w-80 h-80 rounded-full bg-sky-500/40 blur-3xl animate-drift"
                style={{ animationDelay: '-7s' }}
              />
              <span
                className="absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }}
              />
              <span className="relative h-full flex flex-col items-center justify-center text-center px-6 text-white">
                <span className="relative grid place-items-center w-14 h-14 sm:w-24 sm:h-24 mb-2 sm:mb-4">
                  <span className="absolute inset-0 rounded-full bg-white/20 animate-ping" />
                  <span className="relative grid place-items-center w-full h-full rounded-full bg-white text-navy-800 shadow-2xl transition-transform group-hover:scale-110">
                    <svg viewBox="0 0 24 24" className="w-7 h-7 sm:w-10 sm:h-10 ml-1" fill="currentColor" aria-hidden="true">
                      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                    </svg>
                  </span>
                </span>
                <span className="font-display font-extrabold text-base sm:text-2xl leading-tight">
                  {t('Как записать стажёра')}
                  <br />
                  <span className="bg-gradient-to-r from-violet-100 to-sky-400 bg-clip-text text-transparent">
                    {t('и следить за его успехами')}
                  </span>
                </span>
                <span className="mt-2 sm:mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium">
                  ▶ {video.duration} · {video.label}
                </span>
              </span>
            </button>
          )}
        </div>

        <div className="lg:col-span-2 p-5 sm:p-6 flex flex-col">
          <span className="self-start inline-flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400 px-3 py-1 text-xs font-semibold">
            🎬 {t('Видео-инструкция')}
          </span>
          <h2 className="font-display font-extrabold text-xl mt-3">{t('Посмотрите, прежде чем заполнять анкету')}</h2>
          <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
            {t('Короткое видео для руководителя: меньше двух минут — и всё понятно.')}
          </p>
          <ul className="mt-4 space-y-2.5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm">
                <span className="w-8 h-8 shrink-0 rounded-xl bg-navy-50 dark:bg-navy-800 grid place-items-center">{p.icon}</span>
                <span className="pt-1.5">{t(p.text)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-5">
            <div className="text-xs font-medium text-navy-400 dark:text-navy-500 mb-2">{t('Язык видео')}</div>
            <div className="inline-flex rounded-xl bg-navy-50 dark:bg-navy-800 p-1">
              {VIDEOS.map((v) => (
                <button
                  key={v.lang}
                  type="button"
                  onClick={() => setVideoLang(v.lang)}
                  className={
                    'px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ' +
                    (v.lang === videoLang
                      ? 'bg-white dark:bg-navy-700 text-navy-800 dark:text-white shadow-sm'
                      : 'text-navy-400 hover:text-navy-700 dark:hover:text-navy-200')
                  }
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
