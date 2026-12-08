import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { activeVisibleGroups, isTrainerAdmin } from '../../lib/roles'
import { downloadIspringReport, ISPRING_URL } from '../../lib/ispringReport'
import { filterInternsBySearch } from '../../lib/internSearch'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'
import { EmptyNote, MiniBar, PageHero, SearchBox } from '../../components/ui/Page.jsx'

const COLUMNS = [
  { key: 'lastName', label: msg('Фамилия') },
  { key: 'firstName', label: msg('Имя') },
  { key: 'email', label: msg('Электронная почта') },
  { key: 'department', label: msg('Подразделение') },
  { key: 'position', label: msg('Должность') },
  { key: 'city', label: msg('Город/район') },
]

const STRIPES = ['border-l-sky-500', 'border-l-violet-500', 'border-l-teal-500', 'border-l-warning-500', 'border-l-rose-500']

export default function IspringTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { groups, interns: allInterns, trainers } = data
  const admin = isTrainerAdmin(currentTrainer)
  const [searchByGroup, setSearchByGroup] = useState({})
  // Раскрытые группы; по умолчанию раскрыта первая (самая свежая).
  const [openIds, setOpenIds] = useState({})

  const myGroups = activeVisibleGroups(groups, currentTrainer).sort(compareGroupsFresh)
  // Логины создаются после начала обучения — сбор анкет закрыт и группа стартовала.
  const startedGroups = myGroups.filter((g) => !g.isOpen && g.endDate)

  const startedIds = new Set(startedGroups.map((g) => g.id))
  const startedInterns = allInterns.filter((i) => startedIds.has(i.groupId))
  const withLogin = startedInterns.filter((i) => i.ispringLogin).length

  function patchIntern(id, patch) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }))
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="🔐"
        gradient="teal"
        title={t('Логины iSpring')}
        subtitle={
          t('Анкетные данные подтягиваются автоматически из списка стажёров группы после начала обучения.') +
          ' ' +
          (admin
            ? t('Логин и пароль iSpring заполняет только главный логин.')
            : t('Логин и пароль iSpring заполняет главный логин — здесь они доступны для просмотра.'))
        }
        tiles={[
          { icon: '🗂', accent: 'bg-sky-400/30', label: t('Групп начали обучение'), value: startedGroups.length },
          { icon: '👥', accent: 'bg-violet-400/40', label: t('Стажёров'), value: startedInterns.length },
          { icon: '🔑', accent: 'bg-success-500/40', label: t('Логин выдан'), value: `${withLogin} / ${startedInterns.length}` },
        ]}
      >
        <a
          href={ISPRING_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-semibold bg-white text-teal-700 shadow hover:bg-teal-50 transition-colors text-sm"
        >
          🌐 {t('Открыть сайт iSpring')}
        </a>
      </PageHero>

      {startedGroups.length === 0 ? (
        <EmptyNote icon="⏳">
          {t('Пока нет групп, начавших обучение — раздел заполнится, когда закроется сбор анкет хотя бы одной группы.')}
        </EmptyNote>
      ) : (
        <div className="space-y-4">
          {startedGroups.map((group, idx) => {
            // Нумерация — по алфавиту внутри группы; номер не меняется при поиске.
            const interns = allInterns
              .filter((i) => i.groupId === group.id)
              .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
            const numberOf = new Map(interns.map((i, n) => [i.id, n + 1]))
            const trainerName = trainers.find((tr) => tr.id === group.ownerId)?.name || ''
            const groupSearch = searchByGroup[group.id] || ''
            const visibleInterns = filterInternsBySearch(interns, groupSearch)
            const filled = interns.filter((i) => i.ispringLogin).length
            const open = openIds[group.id] ?? idx === 0
            return (
              <div
                key={group.id}
                className={
                  'rounded-2xl border border-l-4 bg-white dark:bg-navy-900 overflow-hidden shadow-sm ' +
                  STRIPES[idx % STRIPES.length] +
                  (open ? ' border-sky-200 dark:border-sky-500/30' : ' border-navy-100 dark:border-navy-800')
                }
              >
                <div className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="font-semibold text-lg leading-snug">{group.name}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400">
                        👤 {t('Тренер')}: {trainerName || t('без тренера')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full font-semibold bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                        {t('Стажёров: {n}', { n: interns.length })}
                      </span>
                    </div>
                  </div>
                  <div className="w-40 space-y-1">
                    <div className="text-xs text-navy-500 dark:text-navy-400">
                      🔑 {t('Логин выдан')}:{' '}
                      <span className="font-bold text-success-600">
                        {filled}/{interns.length}
                      </span>
                    </div>
                    <MiniBar value={filled} total={interns.length} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => downloadIspringReport(group, interns, trainerName)}
                      disabled={interns.length === 0}
                      className="btn-secondary text-sm"
                    >
                      ⬇ {t('Скачать Excel')}
                    </button>
                    <button
                      onClick={() => setOpenIds((p) => ({ ...p, [group.id]: !open }))}
                      className={
                        'px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ' +
                        (open
                          ? 'bg-sky-500 text-white'
                          : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300')
                      }
                    >
                      {open ? t('Свернуть') + ' ▴' : t('Показать список') + ' ▾'}
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="border-t border-navy-100 dark:border-navy-800 p-4 space-y-3 animate-fadein">
                    {interns.length === 0 ? (
                      <p className="text-navy-400 dark:text-navy-500 text-sm">{t('В группе пока нет стажёров.')}</p>
                    ) : (
                      <>
                        <SearchBox
                          value={groupSearch}
                          onChange={(v) => setSearchByGroup((prev) => ({ ...prev, [group.id]: v }))}
                          placeholder={t('Поиск по ФИО, email...')}
                        />
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm min-w-[900px]">
                            <thead>
                              <tr className="text-left text-xs uppercase tracking-wide text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-700">
                                <th className="py-2 pr-3 w-10 font-semibold">№</th>
                                {COLUMNS.map((c) => (
                                  <th key={c.key} className="py-2 pr-3 whitespace-nowrap font-semibold">
                                    {t(c.label)}
                                  </th>
                                ))}
                                <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Логин iSpring')}</th>
                                <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Пароль iSpring')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visibleInterns.length === 0 && (
                                <tr>
                                  <td colSpan={COLUMNS.length + 3} className="py-4 text-center text-navy-400 dark:text-navy-500">
                                    {t('Совпадений не найдено')}
                                  </td>
                                </tr>
                              )}
                              {visibleInterns.map((i) => (
                                <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0 hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                                  <td className="py-1.5 pr-3">
                                    <span className="inline-grid place-items-center w-7 h-7 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300 text-xs font-bold">
                                      {numberOf.get(i.id)}
                                    </span>
                                  </td>
                                  {COLUMNS.map((c) => (
                                    <td key={c.key} className="py-1.5 pr-3 whitespace-nowrap">
                                      {i[c.key]}
                                    </td>
                                  ))}
                                  <td className="py-1.5 pr-3">
                                    {admin ? (
                                      <input
                                        className="field-input min-w-[140px]"
                                        value={i.ispringLogin || ''}
                                        onChange={(e) => patchIntern(i.id, { ispringLogin: e.target.value })}
                                      />
                                    ) : (
                                      i.ispringLogin || <span className="text-navy-400 dark:text-navy-500">—</span>
                                    )}
                                  </td>
                                  <td className="py-1.5 pr-3">
                                    {admin ? (
                                      <input
                                        className="field-input min-w-[140px]"
                                        value={i.ispringPassword || ''}
                                        onChange={(e) => patchIntern(i.id, { ispringPassword: e.target.value })}
                                      />
                                    ) : (
                                      i.ispringPassword || <span className="text-navy-400 dark:text-navy-500">—</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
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
