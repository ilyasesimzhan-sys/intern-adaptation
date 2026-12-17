import { useEffect, useState } from 'react'
import Avatar from './Avatar.jsx'
import { REGIONS } from '../lib/constants'
import { copyText } from '../lib/clipboard'
import { formatDate } from '../lib/date'
import { useI18n } from '../i18n/I18nContext.jsx'

// Боковая панель с анкетными данными стажёра: открывается поверх журнала, без перехода на другую страницу.
// Сверху — контакты (позвонить, WhatsApp, скопировать), ниже — остальные поля анкеты и посещаемость.

const digitsOf = (v) => (v || '').replace(/\D/g, '')
const isPhone = (v) => digitsOf(v).length >= 10

function phoneHref(v) {
  const d = digitsOf(v)
  return 'tel:+' + (d.length === 10 ? '7' + d : d.length === 11 && d[0] === '8' ? '7' + d.slice(1) : d)
}
function waHref(v) {
  const d = digitsOf(v)
  return 'https://wa.me/' + (d.length === 10 ? '7' + d : d.length === 11 && d[0] === '8' ? '7' + d.slice(1) : d)
}

function ContactRow({ label, name, value }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const phone = isPhone(value)

  async function copy() {
    if (await copyText(value)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <div className="py-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{label}</div>
      {name && <div className="mt-0.5 font-semibold">{name}</div>}
      {value ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className={'select-all ' + (phone ? 'font-semibold tabular-nums' : 'text-sm')}>{value}</span>
          <div className="flex gap-1.5 ml-auto">
            {phone && (
              <>
                <a href={phoneHref(value)} className="btn-secondary text-xs px-2.5 py-1" title={t('Позвонить')}>
                  📞 {t('Позвонить')}
                </a>
                <a
                  href={waHref(value)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary text-xs px-2.5 py-1"
                  title="WhatsApp"
                >
                  💬 WhatsApp
                </a>
              </>
            )}
            <button onClick={copy} className="btn-secondary text-xs px-2.5 py-1" title={t('Скопировать')}>
              {copied ? '✓ ' + t('Скопировано') : '⧉'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-0.5 text-sm text-navy-400 dark:text-navy-500">{t('Не указан')}</div>
      )}
    </div>
  )
}

export default function InternProfileDrawer({ intern, group, lessons = [], onClose }) {
  const { t } = useI18n()

  useEffect(() => {
    if (!intern) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [intern, onClose])

  if (!intern) return null

  const region = REGIONS.find((r) => r.value === intern.region)
  const fields = [
    [t('Подразделение'), intern.department],
    [t('Должность'), intern.position],
    [t('Регион'), region ? t(region.label) : intern.region],
    [t('Город/район'), intern.city],
    [t('Почта'), intern.email],
  ]

  // Посещаемость — по занятиям, которые прошли после добавления стажёра в группу.
  const counted = lessons.filter((l) => !(intern.joinedAt && l.date && l.date < intern.joinedAt))
  const present = counted.filter((l) => intern.attendance?.[l.id]).length
  const missed = counted.filter((l) => !intern.attendance?.[l.id])

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t('Анкета стажёра')}>
      <div className="absolute inset-0 bg-navy-950/40 animate-fadein" onClick={onClose} />
      <aside className="relative w-full sm:w-[420px] h-full overflow-y-auto bg-white dark:bg-navy-900 shadow-2xl animate-slidein-right">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-navy-900/95 backdrop-blur px-5 pt-5 pb-4 border-b border-navy-100 dark:border-navy-800">
          <div className="flex items-start gap-3">
            <Avatar name={`${intern.firstName} ${intern.lastName}`} size={44} />
            <div className="flex-1 min-w-0">
              <div className="text-xs text-navy-400 dark:text-navy-500">{t('Анкета стажёра')}</div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                {intern.lastName} {intern.firstName}
              </h2>
              {group?.name && <div className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">{group.name}</div>}
              {intern.withdrawn && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-navy-100 text-navy-500 dark:bg-navy-800 dark:text-navy-300">
                  {t('Отказался от обучения')}
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="shrink-0 w-8 h-8 rounded-full hover:bg-navy-100 dark:hover:bg-navy-800 text-xl leading-none text-navy-500"
              title={t('Закрыть')}
              aria-label={t('Закрыть')}
            >
              ×
            </button>
          </div>
        </div>

        <div className="px-5 pb-6">
          <div className="divide-y divide-navy-100 dark:divide-navy-800">
            <ContactRow label={t('Телефон')} value={intern.phone} />
            <ContactRow label={t('Руководитель')} name={intern.managerName} value={intern.managerContact} />
          </div>

          {counted.length > 0 && (
            <div className="mt-2 rounded-xl bg-navy-50 dark:bg-navy-800/60 px-4 py-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{t('Посещаемость')}</div>
              <div className="mt-0.5 font-semibold">
                {t('{n} из {total} занятий', { n: present, total: counted.length })}
              </div>
              {missed.length > 0 && (
                <div className="mt-1 text-xs text-navy-500 dark:text-navy-400">
                  {t('Пропустил:')}{' '}
                  {missed.map((l) => `${t('день {n}', { n: lessons.indexOf(l) + 1 })}${l.date ? ` (${formatDate(l.date)})` : ''}`).join(', ')}
                </div>
              )}
            </div>
          )}

          <dl className="mt-4 divide-y divide-navy-100 dark:divide-navy-800">
            {fields.map(([label, value]) => (
              <div key={label} className="py-2.5 grid grid-cols-[130px_1fr] gap-3 text-sm">
                <dt className="text-navy-400 dark:text-navy-500">{label}</dt>
                <dd className={'min-w-0 break-words ' + (value ? 'font-medium' : 'text-navy-400 dark:text-navy-500')}>
                  {value || t('Не указан')}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  )
}
