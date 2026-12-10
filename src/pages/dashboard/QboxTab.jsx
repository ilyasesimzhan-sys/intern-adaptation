import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { activeVisibleGroups, isTrainerAdmin } from '../../lib/roles'
import { downloadQboxReport, qboxByTrainer, qboxGranted, qboxGroupStarted, qboxInternsOf } from '../../lib/qbox'
import { filterInternsBySearch } from '../../lib/internSearch'
import { formatDate } from '../../lib/date'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'
import Avatar from '../../components/Avatar.jsx'
import { EmptyNote, MiniBar, PageHero, Panel, Pill, SearchBox } from '../../components/ui/Page.jsx'

const COLUMNS = [
  { key: 'lastName', label: msg('Фамилия') },
  { key: 'firstName', label: msg('Имя') },
  { key: 'department', label: msg('Подразделение') },
  { key: 'position', label: msg('Должность') },
  { key: 'city', label: msg('Город/район') },
]

const STRIPES = ['border-l-violet-500', 'border-l-sky-500', 'border-l-teal-500', 'border-l-warning-500', 'border-l-rose-500']

// Контроль для главного тренера: у кого из тренеров доступы в Qbox ещё не выданы.
function TrainerControl({ rows }) {
  const { t } = useI18n()
  if (rows.length === 0) return null
  return (
    <Panel icon="🧭" tone="bg-violet-500" title={t('Контроль по тренерам')} sub={t('Сколько стажёров начавшихся групп получили доступ в Qbox')}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-800">
              <th className="py-2 pr-3">{t('Тренер')}</th>
              <th className="py-2 pr-3 text-right">{t('Групп')}</th>
              <th className="py-2 pr-3 text-right">{t('Стажёров')}</th>
              <th className="py-2 pr-3 text-right">{t('Доступ передан')}</th>
              <th className="py-2 pr-3 w-56">{t('Выполнение')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 0
              const left = r.total - r.done
              return (
                <tr key={r.trainer.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <Avatar src={r.trainer.photo} name={r.trainer.name} position={r.trainer.photoPosition} size={28} />
                      <span className="font-medium">{r.trainer.name}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-right">{r.groups}</td>
                  <td className="py-2 pr-3 text-right">{r.total}</td>
                  <td className="py-2 pr-3 text-right font-semibold">
                    <span className={left ? 'text-danger-600 dark:text-danger-500' : 'text-success-600 dark:text-success-500'}>
                      {r.done} / {r.total}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-navy-100 dark:bg-navy-800 overflow-hidden">
                        <div className={'h-full rounded-full ' + (left ? 'bg-warning-500' : 'bg-success-500')} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-20 text-right text-xs">{left ? t('нет у {n}', { n: left }) : '✓ ' + t('все')}</span>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

export default function QboxTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { groups, interns: allInterns, trainers } = data
  const admin = isTrainerAdmin(currentTrainer)
  const [searchByGroup, setSearchByGroup] = useState({})
  const [openIds, setOpenIds] = useState({})
  const [pickedTrainerId, setPickedTrainerId] = useState(null)

  // Обычный тренер видит только свои группы. Главный тренер выбирает, чьи группы смотреть — по одному тренеру.
  const allStarted = activeVisibleGroups(groups, currentTrainer).filter(qboxGroupStarted).sort(compareGroupsFresh)
  const trainersWithGroups = trainers
    .filter((tr) => allStarted.some((g) => g.ownerId === tr.id))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'))
  const defaultTrainerId = trainersWithGroups.some((tr) => tr.id === currentTrainer?.id) ? currentTrainer.id : trainersWithGroups[0]?.id
  const viewedTrainerId = admin ? (trainersWithGroups.some((tr) => tr.id === pickedTrainerId) ? pickedTrainerId : defaultTrainerId) : currentTrainer?.id
  const startedGroups = allStarted.filter((g) => g.ownerId === viewedTrainerId)
  const startedInterns = startedGroups.flatMap((g) => qboxInternsOf(g, allInterns))
  const granted = startedInterns.filter(qboxGranted).length

  function patchIntern(id, patch) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => {
        if (i.id !== id) return i
        const next = { ...i, ...patch }
        // Без логина или пароля доступ не может считаться переданным.
        if (!next.qboxLogin || !next.qboxPassword) next.qboxGrantedAt = null
        return next
      }),
    }))
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="📚"
        gradient="violet"
        title={t('Логины Qbox')}
        subtitle={t(
          'Доступ стажёров в базу знаний Qbox. Логин и пароль вносит тренер, который ведёт группу (или главный тренер), а после передачи стажёру отмечает «Доступ передан».',
        )}
        tiles={[
          { icon: '🗂', accent: 'bg-sky-400/30', label: t('Групп начали обучение'), value: startedGroups.length },
          { icon: '👥', accent: 'bg-violet-400/40', label: t('Стажёров'), value: startedInterns.length },
          { icon: '✅', accent: 'bg-success-500/40', label: t('Доступ передан'), value: `${granted} / ${startedInterns.length}` },
          { icon: '⏳', accent: 'bg-warning-500/40', label: t('Осталось выдать'), value: startedInterns.length - granted },
        ]}
      />

      {admin && <TrainerControl rows={qboxByTrainer(groups.filter((g) => !g.archived), allInterns, trainers)} />}

      {admin && trainersWithGroups.length > 0 && (
        <Panel>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-navy-400">{t('Тренер')}</div>
            <div className="flex flex-wrap gap-2">
              {trainersWithGroups.map((tr) => {
                const list = allStarted.filter((g) => g.ownerId === tr.id).flatMap((g) => qboxInternsOf(g, allInterns))
                const left = list.filter((i) => !qboxGranted(i)).length
                return (
                  <Pill key={tr.id} active={tr.id === viewedTrainerId} activeClass="bg-violet-500 text-white border-violet-500" onClick={() => setPickedTrainerId(tr.id)}>
                    <Avatar src={tr.photo} name={tr.name} position={tr.photoPosition} size={20} />
                    {tr.name}
                    {tr.id === currentTrainer?.id ? ` (${t('я')})` : ''}
                    {left > 0 && <span className="text-[10px] font-bold px-1.5 rounded-full bg-warning-500 text-white">{left}</span>}
                  </Pill>
                )
              })}
            </div>
          </div>
        </Panel>
      )}

      {startedGroups.length === 0 ? (
        <EmptyNote icon="⏳">
          {t('Пока нет групп, начавших обучение — раздел заполнится, когда закроется сбор анкет хотя бы одной группы.')}
        </EmptyNote>
      ) : (
        <div className="space-y-4">
          {startedGroups.map((group, idx) => {
            const interns = qboxInternsOf(group, allInterns)
            const numberOf = new Map(interns.map((i, n) => [i.id, n + 1]))
            const trainerName = trainers.find((tr) => tr.id === group.ownerId)?.name || ''
            // Вносить логины может тренер группы, а также главный тренер (подстраховать тренера).
            const canEdit = admin || group.ownerId === currentTrainer?.id
            const groupSearch = searchByGroup[group.id] || ''
            const visibleInterns = filterInternsBySearch(interns, groupSearch)
            const done = interns.filter(qboxGranted).length
            const open = openIds[group.id] ?? idx === 0
            return (
              <div
                key={group.id}
                className={
                  'rounded-2xl border border-l-4 bg-white dark:bg-navy-900 overflow-hidden shadow-sm ' +
                  STRIPES[idx % STRIPES.length] +
                  (open ? ' border-violet-200 dark:border-violet-500/30' : ' border-navy-100 dark:border-navy-800')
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
                      {done < interns.length && (
                        <span className="px-2.5 py-1 rounded-full font-semibold bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500">
                          ⚠ {t('Доступ не выдан: {n}', { n: interns.length - done })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-40 space-y-1">
                    <div className="text-xs text-navy-500 dark:text-navy-400">
                      ✅ {t('Доступ передан')}:{' '}
                      <span className="font-bold text-success-600">
                        {done}/{interns.length}
                      </span>
                    </div>
                    <MiniBar value={done} total={interns.length} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => downloadQboxReport(group, interns, trainerName)}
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
                          ? 'bg-violet-500 text-white'
                          : 'bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300')
                      }
                    >
                      {open ? t('Свернуть') + ' ▴' : t('Показать список') + ' ▾'}
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="border-t border-navy-100 dark:border-navy-800 p-4 space-y-3 animate-fadein">
                    {!canEdit && (
                      <p className="text-xs text-navy-400 dark:text-navy-500">
                        🔒 {t('Логины и пароли этой группы вносит её тренер — здесь они доступны для просмотра.')}
                      </p>
                    )}
                    {interns.length === 0 ? (
                      <p className="text-navy-400 dark:text-navy-500 text-sm">{t('В группе пока нет стажёров.')}</p>
                    ) : (
                      <>
                        <SearchBox
                          value={groupSearch}
                          onChange={(v) => setSearchByGroup((prev) => ({ ...prev, [group.id]: v }))}
                          placeholder={t('Поиск по ФИО...')}
                        />
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm min-w-[1000px]">
                            <thead>
                              <tr className="text-left text-xs uppercase tracking-wide text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-700">
                                <th className="py-2 pr-3 w-10 font-semibold">№</th>
                                {COLUMNS.map((c) => (
                                  <th key={c.key} className="py-2 pr-3 whitespace-nowrap font-semibold">
                                    {t(c.label)}
                                  </th>
                                ))}
                                <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Логин Qbox')}</th>
                                <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Пароль Qbox')}</th>
                                <th className="py-2 pr-3 whitespace-nowrap font-semibold">{t('Доступ передан')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visibleInterns.length === 0 && (
                                <tr>
                                  <td colSpan={COLUMNS.length + 4} className="py-4 text-center text-navy-400 dark:text-navy-500">
                                    {t('Совпадений не найдено')}
                                  </td>
                                </tr>
                              )}
                              {visibleInterns.map((i) => {
                                const ready = !!(i.qboxLogin && i.qboxPassword)
                                return (
                                  <tr
                                    key={i.id}
                                    className={
                                      'border-b border-navy-50 dark:border-navy-800 last:border-0 hover:bg-navy-50/60 dark:hover:bg-navy-800/40 ' +
                                      (qboxGranted(i) ? '' : 'bg-warning-50/40 dark:bg-warning-500/5')
                                    }
                                  >
                                    <td className="py-1.5 pr-3">
                                      <span className="inline-grid place-items-center w-7 h-7 rounded-full bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300 text-xs font-bold">
                                        {numberOf.get(i.id)}
                                      </span>
                                    </td>
                                    {COLUMNS.map((c) => (
                                      <td key={c.key} className="py-1.5 pr-3 whitespace-nowrap">
                                        {i[c.key]}
                                      </td>
                                    ))}
                                    <td className="py-1.5 pr-3">
                                      {canEdit ? (
                                        <input
                                          className="field-input min-w-[140px]"
                                          value={i.qboxLogin || ''}
                                          onChange={(e) => patchIntern(i.id, { qboxLogin: e.target.value })}
                                        />
                                      ) : (
                                        i.qboxLogin || <span className="text-navy-400 dark:text-navy-500">—</span>
                                      )}
                                    </td>
                                    <td className="py-1.5 pr-3">
                                      {canEdit ? (
                                        <input
                                          className="field-input min-w-[140px]"
                                          value={i.qboxPassword || ''}
                                          onChange={(e) => patchIntern(i.id, { qboxPassword: e.target.value })}
                                        />
                                      ) : (
                                        i.qboxPassword || <span className="text-navy-400 dark:text-navy-500">—</span>
                                      )}
                                    </td>
                                    <td className="py-1.5 pr-3 whitespace-nowrap">
                                      {qboxGranted(i) ? (
                                        <span className="inline-flex items-center gap-1.5">
                                          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500">
                                            ✓ {formatDate(i.qboxGrantedAt)}
                                          </span>
                                          {canEdit && (
                                            <button
                                              onClick={() => patchIntern(i.id, { qboxGrantedAt: null })}
                                              title={t('Снять отметку')}
                                              className="text-navy-400 hover:text-navy-600 dark:hover:text-navy-200 text-xs"
                                            >
                                              ✕
                                            </button>
                                          )}
                                        </span>
                                      ) : canEdit ? (
                                        <button
                                          disabled={!ready}
                                          onClick={() => patchIntern(i.id, { qboxGrantedAt: new Date().toISOString() })}
                                          title={ready ? t('Нажмите, когда логин и пароль переданы стажёру') : t('Сначала внесите логин и пароль')}
                                          className="px-2 py-1 rounded-full text-xs font-semibold border border-success-500 text-success-600 hover:bg-success-50 dark:text-success-500 dark:hover:bg-success-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                                        >
                                          ✓ {t('Передал(а)')}
                                        </button>
                                      ) : (
                                        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500">
                                          {t('Нет')}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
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
