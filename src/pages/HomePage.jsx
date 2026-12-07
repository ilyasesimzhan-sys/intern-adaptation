import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext.jsx'
import StagePath from '../components/StagePath.jsx'
import { groupsWithCounts, openGroupsWithSpace, AUTO_CLOSE_TIME } from '../lib/groups'
import { getCurrentStage } from '../lib/stage'
import { computeGroupStats } from '../lib/groupStats'
import { filterInternsBySearch } from '../lib/internSearch'
import logo from '../assets/logo.jpeg'
import ThemeToggle from '../components/ThemeToggle.jsx'
import Avatar from '../components/Avatar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { formatDate } from '../lib/date'
import { msg, useI18n } from '../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../lib/groupOrder'

function formatWindow(g, t) {
  const from = formatDate(g.startDate)
  const to = formatDate(g.endDate)
  const time = AUTO_CLOSE_TIME
  if (g.isOpen) {
    if (g.startDate && g.endDate) return t('Открыта с {from} по {to} (до {time})', { from, to, time })
    if (g.startDate) return t('Открыта с {from}', { from })
    if (g.endDate) return t('Открыта до {to} {time}', { to, time })
    return t('Открыта')
  }
  if (g.endDate) return t('Закрыта {to}', { to })
  if (g.startDate) return t('Была открыта с {from}', { from })
  return t('Закрыта')
}

const INFO_CARDS = [
  {
    emoji: '📝',
    color: 'bg-sky-500',
    title: msg('Анкета стажёра'),
    text: msg('Анкету заполняет руководитель стажёра, а не сам стажёр — это ускоряет и упрощает сбор данных.'),
    to: '/submit',
  },
  {
    emoji: '⚖️',
    color: 'bg-violet-500',
    title: msg('Честное деление'),
    text: msg('Группы формируются автоматически и равномерно, с учётом подразделения и города каждого стажёра.'),
  },
  {
    emoji: '💬',
    color: 'bg-success-500',
    title: msg('Уведомление в WhatsApp'),
    text: msg('После формирования группы каждый стажёр получает приглашение и информацию через WhatsApp.'),
  },
  {
    emoji: '📋',
    color: 'bg-navy-700',
    title: msg('Правила адаптационной программы'),
    text: msg('Полные правила программы доступны руководителям и стажёрам без входа в систему.'),
    to: '/rules',
  },
]

// С какой длины запроса поиск на главной заглядывает в архив (завершённые группы).
const ARCHIVE_SEARCH_MIN_LENGTH = 2

export default function HomePage() {
  const { t } = useI18n()
  const { data, archiveLoaded, requestArchive } = useStore()
  const { settings, groups, interns, trainers } = data
  const [search, setSearch] = useState('')
  // Завершённые (архивные) группы на главной не показываются: в списке только открытые для набора и те,
  // где идёт обучение. Стажёра из архивной группы можно найти только через поиск — архив подгружается
  // из базы, когда в поиске набрано хотя бы ARCHIVE_SEARCH_MIN_LENGTH символов.
  const activeGroups = groups.filter((g) => !g.archived)
  const archivedCount = groups.length - activeGroups.length
  const stage = getCurrentStage(activeGroups, interns)

  const query = search.trim()
  const searchArchive = archivedCount > 0 && query.length >= ARCHIVE_SEARCH_MIN_LENGTH
  const archiveSearching = searchArchive && !archiveLoaded

  useEffect(() => {
    if (searchArchive) requestArchive()
  }, [searchArchive, requestArchive])

  const shownGroups = searchArchive && archiveLoaded ? groups : activeGroups
  const groupsInfo = groupsWithCounts(shownGroups, interns).sort(
    compareGroupsFresh,
  )
  const openGroups = openGroupsWithSpace(groups, interns)
  const collectionOpen = openGroups.length > 0

  const groupRows = groupsInfo
    .map((g) => {
      const members = interns.filter((i) => i.groupId === g.id)
      const visibleMembers = filterInternsBySearch(members, query)
      return { group: g, members, visibleMembers }
    })
    .filter((r) => !query || r.visibleMembers.length > 0)

  return (
    <div className="min-h-screen">
      <header className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-700 to-sky-600 text-white">
        <img
          src={logo}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-[-5%] top-1/2 -translate-y-1/2 h-[240%] w-auto max-w-none opacity-80 mix-blend-multiply saturate-150 contrast-125"
        />
        <div className="relative max-w-5xl mx-auto px-4 py-8">
          <div className="absolute right-4 top-4">
            <ThemeToggle className="!bg-white/10 !border-white/30 !text-white hover:!bg-white/20" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold pr-32">{t(settings.programName)}</h1>
            <p className="text-navy-100 mt-2 max-w-2xl">
              {t(
                'Единое место сбора анкет, формирования учебных групп и сопровождения стажёров на протяжении всей программы адаптации.',
              )}
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-4">
              <Link to="/submit" className="btn bg-white text-navy-800 hover:bg-sky-50">
                {t('Заполнить анкету стажёра')}
              </Link>
              <Link to="/login" className="text-sm text-navy-100 underline hover:text-white">
                {t('Вход для тренеров')}
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        <section className="card">
          <StagePath current={stage} />
        </section>

        <section className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={
                  'inline-block w-2.5 h-2.5 rounded-full ' + (collectionOpen ? 'bg-success-500' : 'bg-danger-500')
                }
              />
              <span className="font-semibold">{collectionOpen ? t('Сбор анкет открыт') : t('Сбор анкет закрыт')}</span>
            </div>
            <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
              {collectionOpen
                ? t('Открыто групп: {n}', { n: openGroups.length })
                : t('Сейчас нет открытых групп для приёма анкет.')}
            </p>
          </div>
          <Link to="/submit" className="btn-primary">
            {t('Заполнить анкету')}
          </Link>
        </section>

        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {INFO_CARDS.map((c) => {
            const content = (
              <>
                <div className={'w-10 h-10 rounded-xl flex items-center justify-center text-lg mb-3 ' + c.color}>
                  <span role="img" aria-hidden="true">
                    {c.emoji}
                  </span>
                </div>
                <h3 className="font-semibold mb-2">{t(c.title)}</h3>
                <p className="text-sm text-navy-500 dark:text-navy-400">{t(c.text)}</p>
              </>
            )
            return c.to ? (
              <Link
                key={c.title}
                to={c.to}
                className="card hover:bg-navy-50 dark:hover:bg-navy-800/60 transition-colors"
              >
                {content}
              </Link>
            ) : (
              <div key={c.title} className="card">
                {content}
              </div>
            )
          })}
        </section>

        <section className="card">
          <h2 className="text-lg font-bold mb-1">{t('Группы и прогресс стажёров')}</h2>
          <p className="text-sm text-navy-500 dark:text-navy-400 mb-4">
            {t(
              'Здесь видно, когда каждая группа открылась и закроется. Руководитель может открыть карточку своего стажёра и посмотреть посещаемость, домашние задания и результат экзамена — без входа в систему.',
            )}
          </p>
          {groups.length === 0 ? (
            <EmptyState
              icon="🗂️"
              title={t('Пока нет ни одной группы')}
              description={t('Как только тренер создаст группу и откроет приём анкет, она появится здесь.')}
            />
          ) : (
            <>
              <input
                className="field-input max-w-xs"
                placeholder={t('Поиск стажёра по ФИО, городу, подразделению...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <p className="text-xs text-navy-400 dark:text-navy-500 mt-1.5 mb-4 min-h-[1px]">
                {archivedCount > 0 &&
                  t('Завершённые группы в списке не показываются, но стажёра из такой группы можно найти через поиск.')}
              </p>
              {archiveSearching ? (
                <p className="text-sm text-navy-400 dark:text-navy-500">{t('Идёт поиск, включая завершённые группы...')}</p>
              ) : groupRows.length === 0 ? (
                query ? (
                  <p className="text-sm text-navy-400 dark:text-navy-500">{t('Совпадений не найдено.')}</p>
                ) : (
                  <EmptyState
                    icon="🗂️"
                    title={t('Сейчас нет текущих групп')}
                    description={t('Как только тренер создаст группу и откроет приём анкет, она появится здесь.')}
                  />
                )
              ) : (
                <div className="space-y-5">
                  {groupRows.map(({ group: g, members, visibleMembers }) => {
                    const owner = trainers.find((t) => t.id === g.ownerId)
                    const stats = computeGroupStats(g, members)
                    const hasProgress = stats.attendancePct !== null
                    return (
                  <div
                    key={g.id}
                    className={
                      'rounded-xl border-l-4 pl-4 py-1 ' + (g.isOpen ? 'border-success-500' : 'border-sky-500')
                    }
                  >
                    <h3 className="font-semibold text-navy-700 dark:text-navy-100 mb-1 flex flex-wrap items-center gap-2">
                      <span
                        className={
                          'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-display font-extrabold text-[15px] tracking-wide text-white shadow-md ring-1 ring-white/20 bg-gradient-to-r ' +
                          (g.isOpen ? 'from-success-600 to-success-500' : 'from-navy-600 to-sky-500')
                        }
                      >
                        <span aria-hidden="true">🎓</span>
                        {g.name}
                      </span>
                      <span
                        className={
                          'text-xs font-medium px-2 py-0.5 rounded-full ' +
                          (g.isOpen
                            ? 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-400'
                            : 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400')
                        }
                      >
                        {g.archived
                          ? t('обучение завершено')
                          : g.isOpen
                            ? t('приём открыт')
                            : t('сбор закрыт — идёт обучение')}
                      </span>
                      <span className="text-xs text-navy-400 dark:text-navy-500 font-normal">{formatWindow(g, t)}</span>
                    </h3>
                    <p className="text-xs text-navy-500 dark:text-navy-400 mb-2">
                      {t('Тренер:')}{' '}
                      <span className="font-medium text-navy-700 dark:text-navy-200">
                        {owner?.name || t('без владельца')}
                      </span>
                      {owner?.phone && <> · {owner.phone}</>}
                      {owner?.email && <> · {owner.email}</>}
                    </p>
                    {hasProgress && (
                      <div className="flex flex-wrap items-center gap-3 mb-3 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 dark:bg-navy-800 px-2.5 py-1">
                          <span className="text-navy-400 dark:text-navy-500">{t('Посещаемость')}</span>
                          <span className="font-semibold text-navy-700 dark:text-navy-100">{stats.attendancePct}%</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 dark:bg-navy-800 px-2.5 py-1">
                          <span className="text-navy-400 dark:text-navy-500">{t('ДЗ')}</span>
                          <span className="font-semibold text-navy-700 dark:text-navy-100">{stats.homeworkPct}%</span>
                        </span>
                        {stats.exam.passed > 0 && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-50 dark:bg-success-500/10 px-2.5 py-1">
                            <span className="font-semibold text-success-600 dark:text-success-400">
                              {t('{passed}/{total} сдали экзамен', { passed: stats.exam.passed, total: members.length })}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                    {members.length === 0 ? (
                      <p className="text-sm text-navy-400 dark:text-navy-500">{t('Пока нет стажёров в этой группе.')}</p>
                    ) : (
                      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {visibleMembers.map((i) => (
                          <li key={i.id}>
                            <Link
                              to={`/progress/${i.id}`}
                              className={
                                'flex items-center justify-between gap-2 rounded-lg border border-navy-100 dark:border-navy-700 px-3 py-2 text-sm hover:bg-navy-50 dark:hover:bg-navy-800/60 ' +
                                (i.withdrawn ? 'opacity-60' : '')
                              }
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Avatar name={`${i.firstName} ${i.lastName}`} size={26} />
                                <span className={'truncate ' + (i.withdrawn ? 'line-through text-navy-400 dark:text-navy-500' : '')}>
                                  {i.lastName} {i.firstName}
                                </span>
                                {i.withdrawn && (
                                  <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-danger-50 text-danger-500 dark:bg-danger-500/10 dark:text-danger-400">
                                    {t('Отказался')}
                                  </span>
                                )}
                              </span>
                              <span className="text-navy-400 dark:text-navy-500 shrink-0">{i.city}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  )
}
