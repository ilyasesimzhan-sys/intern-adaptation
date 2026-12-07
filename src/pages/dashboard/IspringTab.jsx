import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { activeVisibleGroups, isTrainerAdmin } from '../../lib/roles'
import { downloadIspringReport } from '../../lib/ispringReport'
import { filterInternsBySearch } from '../../lib/internSearch'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'

const COLUMNS = [
  { key: 'lastName', label: msg('Фамилия') },
  { key: 'firstName', label: msg('Имя') },
  { key: 'email', label: msg('Электронная почта') },
  { key: 'department', label: msg('Подразделение') },
  { key: 'position', label: msg('Должность') },
  { key: 'city', label: msg('Город/район') },
]

export default function IspringTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { groups, interns: allInterns, trainers } = data
  const admin = isTrainerAdmin(currentTrainer)
  const [searchByGroup, setSearchByGroup] = useState({})

  const myGroups = activeVisibleGroups(groups, currentTrainer).sort(
    compareGroupsFresh,
  )
  // Логины создаются после начала обучения — сбор анкет закрыт и группа стартовала.
  const startedGroups = myGroups.filter((g) => !g.isOpen && g.endDate)

  function patchIntern(id, patch) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }))
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">{t('Логины iSpring')}</h1>
      <p className="text-sm text-navy-500 dark:text-navy-400">
        {t('Анкетные данные подтягиваются автоматически из списка стажёров группы после начала обучения.')}{' '}
        {admin
          ? t('Логин и пароль iSpring заполняет только главный логин.')
          : t('Логин и пароль iSpring заполняет главный логин — здесь они доступны для просмотра.')}
      </p>

      {startedGroups.length === 0 ? (
        <p className="text-navy-400 dark:text-navy-500">
          {t('Пока нет групп, начавших обучение — раздел заполнится, когда закроется сбор анкет хотя бы одной группы.')}
        </p>
      ) : (
        <div className="space-y-6">
          {startedGroups.map((group) => {
            // Нумерация — по алфавиту внутри группы; номер не меняется при поиске.
            const interns = allInterns
              .filter((i) => i.groupId === group.id)
              .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
            const numberOf = new Map(interns.map((i, idx) => [i.id, idx + 1]))
            const trainerName = trainers.find((tr) => tr.id === group.ownerId)?.name || ''
            const groupSearch = searchByGroup[group.id] || ''
            const visibleInterns = filterInternsBySearch(interns, groupSearch)
            return (
              <div key={group.id} className="card space-y-4 border-l-4 border-l-sky-500">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-semibold text-lg">{group.name}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400">
                        👤 {t('Тренер')}: {trainerName || t('без тренера')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full font-semibold bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                        {t('Стажёров: {n}', { n: interns.length })}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => downloadIspringReport(group, interns, trainerName)}
                    disabled={interns.length === 0}
                    className="btn-secondary text-sm"
                  >
                    {t('Скачать Excel')}
                  </button>
                </div>

                {interns.length === 0 ? (
                  <p className="text-navy-400 dark:text-navy-500 text-sm">{t('В группе пока нет стажёров.')}</p>
                ) : (
                  <>
                    <input
                      className="field-input max-w-xs"
                      placeholder={t('Поиск по ФИО, email...')}
                      value={groupSearch}
                      onChange={(e) => setSearchByGroup((prev) => ({ ...prev, [group.id]: e.target.value }))}
                    />
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[900px]">
                      <thead>
                        <tr className="text-left text-navy-500 dark:text-navy-400 border-b border-navy-100 dark:border-navy-700">
                          <th className="py-2 pr-3 w-10">№</th>
                          {COLUMNS.map((c) => (
                            <th key={c.key} className="py-2 pr-3 whitespace-nowrap">
                              {t(c.label)}
                            </th>
                          ))}
                          <th className="py-2 pr-3 whitespace-nowrap">{t('Логин iSpring')}</th>
                          <th className="py-2 pr-3 whitespace-nowrap">{t('Пароль iSpring')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleInterns.length === 0 && (
                          <tr>
                            <td
                              colSpan={COLUMNS.length + 3}
                              className="py-4 text-center text-navy-400 dark:text-navy-500"
                            >
                              {t('Совпадений не найдено')}
                            </td>
                          </tr>
                        )}
                        {visibleInterns.map((i) => (
                          <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                            <td className="py-1.5 pr-3 font-semibold text-navy-400 dark:text-navy-500">{numberOf.get(i.id)}</td>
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
            )
          })}
        </div>
      )}
    </div>
  )
}
