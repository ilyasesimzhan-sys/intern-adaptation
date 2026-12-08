import { useEffect, useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { isTrainerAdmin } from '../../lib/roles'
import { getActiveAnswers, examPercent, getInternExamStatus } from '../../lib/exam'
import { formatDate } from '../../lib/date'
import { filterInternsBySearch } from '../../lib/internSearch'
import { REGIONS } from '../../lib/constants'
import { groupInPeriod } from '../../lib/periodReport'
import { countOutcomes, downloadArchiveReport } from '../../lib/archiveReport'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { EmptyNote, MiniBar, PageHero, Panel, SearchBox } from '../../components/ui/Page.jsx'

const COLUMNS = [
  { key: 'lastName', label: msg('Фамилия') },
  { key: 'firstName', label: msg('Имя') },
  { key: 'email', label: msg('Email') },
  { key: 'region', label: msg('Регион') },
  { key: 'department', label: msg('Подразделение') },
  { key: 'position', label: msg('Должность') },
  { key: 'phone', label: msg('Телефон') },
  { key: 'managerName', label: msg('Руководитель') },
  { key: 'managerContact', label: msg('Контакты руководителя') },
  { key: 'city', label: msg('Город/район') },
]

const NO_REGION = 'none'

const STRIPES = ['border-l-sky-500', 'border-l-violet-500', 'border-l-teal-500', 'border-l-warning-500', 'border-l-rose-500']

function Stat({ icon, label, value, tone }) {
  return (
    <div className={'rounded-xl p-3 ' + tone}>
      <div className="flex items-center gap-1.5 text-xs font-semibold opacity-80">
        <span aria-hidden>{icon}</span>
        {label}
      </div>
      <div className="text-2xl font-bold font-display mt-1">{value}</div>
    </div>
  )
}

// Отчёт по архиву: сколько стажёров прошло обучение за период и в каком регионе, с выгрузкой в Excel.
function ArchiveReport({ archived, interns, trainers }) {
  const { t } = useI18n()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [region, setRegion] = useState('')

  const groups = archived.filter((g) => groupInPeriod(g, from, to))
  const ids = new Set(groups.map((g) => g.id))
  const people = interns.filter(
    (i) => ids.has(i.groupId) && (!region || (region === NO_REGION ? !i.region : i.region === region)),
  )
  const counts = countOutcomes(people)

  // periodText и regionText идут в шапку Excel-отчёта, который остаётся на русском.
  const periodText = from || to ? `${from ? formatDate(from) : '…'} — ${to ? formatDate(to) : '…'}` : 'за всё время'
  const regionText =
    region === NO_REGION ? 'регион не указан' : REGIONS.find((r) => r.value === region)?.label || 'все регионы'

  return (
    <Panel
      icon="📊"
      tone="bg-success-500"
      title={t('Отчёт: сколько стажёров прошло обучение')}
      sub={t('В файле: итоги, разбивка по регионам и группам, список стажёров со всеми данными.')}
      right={
        <button
          disabled={people.length === 0}
          onClick={() => downloadArchiveReport({ groups, interns: people, trainers, periodText, regionText })}
          className="btn-primary"
        >
          {t('⬇ Скачать отчёт в Excel')}
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="field-label">{t('Период обучения с')}</label>
          <input type="date" className="field-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="field-label">{t('по')}</label>
          <input type="date" className="field-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="field-label">{t('Регион')}</label>
          <select className="field-input" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('Все регионы')}</option>
            {REGIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {t(r.label)}
              </option>
            ))}
            <option value={NO_REGION}>{t('Регион не указан')}</option>
          </select>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
        <Stat icon="🗂" label={t('Групп')} value={groups.length} tone="bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300" />
        <Stat icon="👥" label={t('Всего стажёров')} value={counts.total} tone="bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200" />
        <Stat icon="🏆" label={t('Прошли обучение')} value={counts.passed} tone="bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500" />
        <Stat icon="✖" label={t('Не прошли')} value={counts.failed} tone="bg-danger-50 text-danger-600 dark:bg-danger-500/10 dark:text-danger-500" />
        <Stat icon="🚪" label={t('Отказались')} value={counts.withdrawn} tone="bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500" />
      </div>
    </Panel>
  )
}

export default function ArchiveTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer, archiveLoaded, requestArchive } = useStore()
  const { groups, interns, trainers } = data
  const admin = isTrainerAdmin(currentTrainer)

  useEffect(() => {
    requestArchive()
  }, [requestArchive])
  const [searchByGroup, setSearchByGroup] = useState({})
  const [unarchivingId, setUnarchivingId] = useState(null)
  const [openIds, setOpenIds] = useState({})

  const archived = groups
    .filter((g) => g.archived)
    .sort((a, b) => new Date(b.archivedAt || 0) - new Date(a.archivedAt || 0))

  const archivedIds = new Set(archived.map((g) => g.id))
  const archivedInterns = interns.filter((i) => archivedIds.has(i.groupId))
  const totals = countOutcomes(archivedInterns)

  function unarchive(groupId) {
    setUnarchivingId(null)
    update((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === groupId ? { ...g, archived: false, archivedAt: '' } : g)),
    }), { label: `Группа «${groups.find((g) => g.id === groupId)?.name || '—'}» возвращена из архива` })
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="🗄"
        gradient="slate"
        title={t('Архив')}
        subtitle={
          admin
            ? t('Группы, прошедшие весь путь обучения и итоговый экзамен. Доступно всем тренерам на просмотр; главный логин может вернуть группу из архива.')
            : t('Группы, прошедшие весь путь обучения и итоговый экзамен. Доступно всем тренерам на просмотр.')
        }
        tiles={[
          { icon: '🗂', accent: 'bg-sky-400/30', label: t('Групп в архиве'), value: archiveLoaded ? archived.length : '…' },
          { icon: '👥', accent: 'bg-violet-400/40', label: t('Всего стажёров'), value: archiveLoaded ? totals.total : '…' },
          { icon: '🏆', accent: 'bg-success-500/40', label: t('Прошли обучение'), value: archiveLoaded ? totals.passed : '…' },
          { icon: '🚪', accent: 'bg-warning-500/40', label: t('Отказались'), value: archiveLoaded ? totals.withdrawn : '…' },
        ]}
      />

      {!archiveLoaded ? (
        <EmptyNote icon="⏳">{t('Загрузка архива...')}</EmptyNote>
      ) : archived.length === 0 ? (
        <EmptyNote icon="🗄">{t('В архиве пока пусто.')}</EmptyNote>
      ) : (
        <div className="space-y-4">
          <ArchiveReport archived={archived} interns={interns} trainers={trainers} />
          {archived.map((g, idx) => {
            const members = interns.filter((i) => i.groupId === g.id)
            const ownerName = trainers.find((tr) => tr.id === g.ownerId)?.name || t('без владельца')
            const statuses = members.map((i) => getInternExamStatus(i))
            const passed = statuses.filter((s) => s.code === 'passed')
            const groupSearch = searchByGroup[g.id] || ''
            const visibleMembers = filterInternsBySearch(members, groupSearch)
            const open = Boolean(openIds[g.id])

            return (
              <div
                key={g.id}
                className={
                  'rounded-2xl border border-l-4 bg-white dark:bg-navy-900 overflow-hidden shadow-sm ' +
                  STRIPES[idx % STRIPES.length] +
                  (open ? ' border-sky-200 dark:border-sky-500/30' : ' border-navy-100 dark:border-navy-800')
                }
              >
                <div className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="font-semibold text-lg leading-snug">{g.name}</h2>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-full font-semibold bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                        👤 {ownerName}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                        📝 {t('Приём анкет:')} {g.startDate ? formatDate(g.startDate) : '—'} — {g.endDate ? formatDate(g.endDate) : '—'}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                        🗄 {t('Отправлена в архив:')} {g.archivedAt ? formatDate(g.archivedAt) : '—'}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-navy-50 text-navy-500 dark:bg-navy-800 dark:text-navy-400">
                        {t('Группа создана:')} {g.createdAt ? formatDate(g.createdAt) : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="w-40 space-y-1">
                    <div className="text-xs text-navy-500 dark:text-navy-400">
                      {t('Сдали экзамен:')}{' '}
                      <span className="font-bold text-success-600">
                        {passed.length}/{members.length}
                      </span>
                    </div>
                    <MiniBar value={passed.length} total={members.length} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setOpenIds((p) => ({ ...p, [g.id]: !p[g.id] }))}
                      className={
                        'px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ' +
                        (open
                          ? 'bg-sky-500 text-white'
                          : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300')
                      }
                    >
                      👥 {t('Стажёров:')} {members.length} {open ? '▴' : '▾'}
                    </button>
                    {admin &&
                      (unarchivingId === g.id ? (
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold">{t('Вернуть группу в активные?')}</span>
                          <button onClick={() => unarchive(g.id)} className="btn-primary text-xs px-3 py-1.5">
                            {t('Да, вернуть')}
                          </button>
                          <button onClick={() => setUnarchivingId(null)} className="btn-secondary text-xs px-3 py-1.5">
                            {t('Отмена')}
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => setUnarchivingId(g.id)} className="btn-secondary text-xs px-3 py-1.5">
                          ↩ {t('Вернуть из архива')}
                        </button>
                      ))}
                  </div>
                </div>

                {open && (
                  <div className="border-t border-navy-100 dark:border-navy-800 p-4 space-y-3 animate-fadein">
                    {members.length > 0 && (
                      <SearchBox
                        value={groupSearch}
                        onChange={(v) => setSearchByGroup((prev) => ({ ...prev, [g.id]: v }))}
                        placeholder={t('Поиск по ФИО, email, телефону...')}
                      />
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm min-w-[900px]">
                        <thead>
                          <tr className="text-left text-xs uppercase tracking-wide text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-700">
                            {COLUMNS.map((c) => (
                              <th key={c.key} className="py-2 pr-3 whitespace-nowrap font-semibold">
                                {t(c.label)}
                              </th>
                            ))}
                            <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Правильных ответов')}</th>
                            <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Статус экзамена')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleMembers.map((i) => {
                            const answers = getActiveAnswers(i)
                            const status = getInternExamStatus(i)
                            return (
                              <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0 hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                                {COLUMNS.map((c) => (
                                  <td key={c.key} className="py-2 pr-3 whitespace-nowrap">
                                    {i[c.key]}
                                  </td>
                                ))}
                                <td className="py-2 pr-3 font-semibold">{examPercent(answers)}%</td>
                                <td className="py-2 pr-3">
                                  <span className={'px-2 py-1 rounded-full text-xs font-semibold ' + status.cls}>{t(status.label)}</span>
                                </td>
                              </tr>
                            )
                          })}
                          {members.length === 0 && (
                            <tr>
                              <td colSpan={COLUMNS.length + 2} className="py-4 text-center text-navy-400 dark:text-navy-500">
                                {t('В группе не было стажёров')}
                              </td>
                            </tr>
                          )}
                          {members.length > 0 && visibleMembers.length === 0 && (
                            <tr>
                              <td colSpan={COLUMNS.length + 2} className="py-4 text-center text-navy-400 dark:text-navy-500">
                                {t('Совпадений не найдено')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
