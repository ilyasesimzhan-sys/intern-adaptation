import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { activeVisibleGroups, isQboxOperator, isTrainerAdmin } from '../../lib/roles'
import {
  QBOX_STAGE_LABEL,
  QBOX_URL,
  downloadQboxList,
  qboxByTrainer,
  qboxCounts,
  qboxGranted,
  qboxGrantedList,
  qboxGroupStarted,
  qboxInternsOf,
  qboxQueue,
  qboxSdn,
  qboxStage,
} from '../../lib/qbox'
import { filterInternsBySearch } from '../../lib/internSearch'
import { copyText } from '../../lib/clipboard'
import { formatDate } from '../../lib/date'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'
import Avatar from '../../components/Avatar.jsx'
import { EmptyNote, MiniBar, PageHero, Panel, Pill, SearchBox, SegTabs } from '../../components/ui/Page.jsx'

const STRIPES = ['border-l-violet-500', 'border-l-sky-500', 'border-l-teal-500', 'border-l-warning-500', 'border-l-rose-500']

const STAGE_CHIP = {
  nosdn: 'bg-danger-50 text-danger-600 dark:bg-danger-500/10 dark:text-danger-500',
  ready: 'bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500',
  requested: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  granted: 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500',
}

// Шаги выдачи доступа в Qbox — по инструкции «Присвоение доступа к базе знаний».
const HOWTO = [
  msg('Откройте qbox.telecom.kz, введите свой логин и пароль и нажмите белую кнопку «Войти с Keycloak» (не голубую «Войти»).'),
  msg('Выберите модуль «HR» → карточку «Сотрудники».'),
  msg('«Поиск и фильтр» → введите СДН или ФИО стажёра (русскими буквами) → «Применить».'),
  msg('Откройте карточку стажёра → «Редактировать».'),
  msg('Слева «Доступ к базе знаний» → поставьте галочки у нужных разделов → «Сохранить».'),
  msg('Вернитесь сюда и нажмите «✓ Доступ выдан» у этого стажёра.'),
]

function fullName(i) {
  return `${i.lastName || ''} ${i.firstName || ''}`.trim()
}

function StageChip({ intern }) {
  const { t } = useI18n()
  const stage = qboxStage(intern)
  const date = stage === 'granted' ? intern.qboxGrantedAt : stage === 'requested' ? intern.qboxRequestedAt : null
  return (
    <span className={'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap ' + STAGE_CHIP[stage]}>
      {stage === 'granted' ? '✓' : stage === 'requested' ? '⏳' : '⚠'} {t(QBOX_STAGE_LABEL[stage])}
      {date ? ` · ${formatDate(date)}` : ''}
    </span>
  )
}

function CopyButton({ text }) {
  const { t } = useI18n()
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await copyText(text)
        setDone(true)
        setTimeout(() => setDone(false), 1200)
      }}
      className="px-1.5 py-0.5 rounded text-xs text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-500/10"
      title={t('Скопировать')}
    >
      {done ? '✓' : '⧉'}
    </button>
  )
}

function HowTo() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-xl border border-violet-100 dark:border-violet-500/20 bg-violet-50/50 dark:bg-violet-500/5">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left px-4 py-2.5 text-sm font-semibold text-violet-700 dark:text-violet-300">
        📖 {t('Как выдать доступ в Qbox')} {open ? '▴' : '▾'}
      </button>
      {open && (
        <ol className="px-4 pb-3 space-y-1 text-sm list-decimal list-inside text-navy-600 dark:text-navy-300">
          {HOWTO.map((s) => (
            <li key={s}>{t(s)}</li>
          ))}
        </ol>
      )}
    </div>
  )
}

// Очередь для ответственного за Qbox: заявки от тренеров и уже выданные доступы.
function OperatorQueue({ groups, interns, trainers, patchIntern, currentTrainer }) {
  const { t } = useI18n()
  const [view, setView] = useState('queue')
  const [search, setSearch] = useState('')
  const queue = qboxQueue(groups, interns)
  const grantedList = qboxGrantedList(groups, interns)
  const list = filterInternsBySearch(view === 'queue' ? queue : grantedList, search)
  const groupOf = (i) => groups.find((g) => g.id === i.groupId)
  const trainerOf = (g) => trainers.find((tr) => tr.id === g?.ownerId)

  return (
    <Panel icon="📥" tone="bg-violet-500" title={t('Заявки на доступ в Qbox')} sub={t('Тренеры отправляют сюда стажёров с СДН. Выдайте доступ в Qbox и отметьте «Доступ выдан».')}>
      <div className="space-y-3">
        <HowTo />
        <div className="flex flex-wrap items-center gap-3">
          <SegTabs
            value={view}
            onChange={setView}
            items={[
              { key: 'queue', icon: '⏳', label: t('Ждут выдачи'), count: queue.length },
              { key: 'granted', icon: '✅', label: t('Выданы'), count: grantedList.length },
            ]}
          />
          <SearchBox value={search} onChange={setSearch} placeholder={t('Поиск по ФИО...')} />
          <button
            onClick={() => downloadQboxList(view === 'queue' ? queue : grantedList, { groups, trainers, fileName: view === 'queue' ? 'Qbox — заявки' : 'Qbox — выданные доступы' })}
            disabled={list.length === 0}
            className="btn-secondary text-sm"
          >
            ⬇ {t('Скачать Excel')}
          </button>
        </div>
        {list.length === 0 ? (
          <p className="py-4 text-sm text-navy-400 dark:text-navy-500">
            {view === 'queue' ? t('Новых заявок нет.') : t('Пока никому не выдан доступ.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[980px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-700">
                  <th className="py-2 pr-3 w-10">№</th>
                  <th className="py-2 pr-3">{t('ФИО')}</th>
                  <th className="py-2 pr-3">{t('СДН')}</th>
                  <th className="py-2 pr-3">{t('Подразделение')}</th>
                  <th className="py-2 pr-3">{t('Город/район')}</th>
                  <th className="py-2 pr-3">{t('Группа')} / {t('Тренер')}</th>
                  <th className="py-2 pr-3">{view === 'queue' ? t('Заявка от') : t('Выдан')}</th>
                  <th className="py-2 pr-3"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((i, n) => {
                  const g = groupOf(i)
                  return (
                    <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0 hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                      <td className="py-1.5 pr-3 text-navy-400">{n + 1}</td>
                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap">
                        {fullName(i)} <CopyButton text={fullName(i)} />
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap font-mono">
                        {qboxSdn(i)} <CopyButton text={qboxSdn(i)} />
                      </td>
                      <td className="py-1.5 pr-3">{i.department}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{i.city}</td>
                      <td className="py-1.5 pr-3 text-xs">
                        <div>{g?.name}</div>
                        <div className="text-navy-400">{trainerOf(g)?.name}</div>
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(view === 'queue' ? i.qboxRequestedAt : i.qboxGrantedAt)}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap text-right">
                        {view === 'queue' ? (
                          <button
                            onClick={() => patchIntern(i.id, { qboxGrantedAt: new Date().toISOString(), qboxGrantedBy: currentTrainer?.id || null })}
                            className="px-3 py-1 rounded-full text-xs font-semibold bg-success-500 text-white hover:bg-success-600"
                          >
                            ✓ {t('Доступ выдан')}
                          </button>
                        ) : (
                          <button
                            onClick={() => patchIntern(i.id, { qboxGrantedAt: null, qboxGrantedBy: null })}
                            className="text-xs text-navy-400 hover:text-danger-600"
                            title={t('Вернуть в очередь')}
                          >
                            ✕ {t('Отменить')}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  )
}

// Контроль для главного тренера: на каком этапе стажёры каждого тренера.
function TrainerControl({ rows }) {
  const { t } = useI18n()
  if (rows.length === 0) return null
  const num = (n, cls) => <span className={n ? cls + ' font-semibold' : 'text-navy-300 dark:text-navy-600'}>{n}</span>
  return (
    <Panel icon="🧭" tone="bg-violet-500" title={t('Контроль по тренерам')} sub={t('На каком этапе доступ в Qbox у стажёров начавшихся групп')}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-xs text-navy-400 dark:text-navy-500 border-b border-navy-100 dark:border-navy-800">
              <th className="py-2 pr-3">{t('Тренер')}</th>
              <th className="py-2 pr-3 text-right">{t('Стажёров')}</th>
              <th className="py-2 pr-3 text-right">{t('Нет СДН')}</th>
              <th className="py-2 pr-3 text-right">{t('Заявка не отправлена')}</th>
              <th className="py-2 pr-3 text-right">{t('Ждёт выдачи')}</th>
              <th className="py-2 pr-3 text-right">{t('Доступ выдан')}</th>
              <th className="py-2 pr-3 w-44">{t('Выполнение')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 0
              return (
                <tr key={r.trainer.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <Avatar src={r.trainer.photo} name={r.trainer.name} position={r.trainer.photoPosition} size={28} zoom />
                      <span className="font-medium">{r.trainer.name}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-right">{r.total}</td>
                  <td className="py-2 pr-3 text-right">{num(r.nosdn, 'text-danger-600 dark:text-danger-500')}</td>
                  <td className="py-2 pr-3 text-right">{num(r.ready, 'text-warning-600 dark:text-warning-500')}</td>
                  <td className="py-2 pr-3 text-right">{num(r.requested, 'text-sky-600 dark:text-sky-400')}</td>
                  <td className="py-2 pr-3 text-right font-semibold">
                    <span className={r.done < r.total ? 'text-danger-600 dark:text-danger-500' : 'text-success-600 dark:text-success-500'}>
                      {r.done} / {r.total}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    <div className="h-2 rounded-full bg-navy-100 dark:bg-navy-800 overflow-hidden">
                      <div className={'h-full rounded-full ' + (r.done < r.total ? 'bg-warning-500' : 'bg-success-500')} style={{ width: `${pct}%` }} />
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
  const operator = isQboxOperator(currentTrainer)
  const [searchByGroup, setSearchByGroup] = useState({})
  const [openIds, setOpenIds] = useState({})
  const [pickedTrainerId, setPickedTrainerId] = useState(null)
  const operatorName = trainers.find(isQboxOperator)?.name

  function patchIntern(id, patch) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => {
        if (i.id !== id) return i
        const next = { ...i, ...patch }
        // Без СДН заявка теряет смысл — стажёр возвращается на первый шаг.
        if ('sdn' in patch && !String(next.sdn || '').trim()) next.qboxRequestedAt = null
        return next
      }),
    }))
  }

  function sendRequest(list) {
    const ids = new Set(list.map((i) => i.id))
    const now = new Date().toISOString()
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        ids.has(i.id) ? { ...i, sdn: qboxSdn(i), qboxRequestedAt: now, qboxRequestedBy: currentTrainer?.id || null } : i,
      ),
    }))
  }

  const activeGroups = groups.filter((g) => !g.archived)
  const openQbox = (
    <a
      href={QBOX_URL}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-semibold bg-white text-violet-700 shadow hover:bg-violet-50 transition-colors text-sm"
    >
      🌐 {t('Открыть Qbox')}
    </a>
  )

  // Ответственный за Qbox видит только очередь заявок.
  if (operator) {
    const c = qboxCounts(activeGroups, allInterns)
    const today = new Date().toDateString()
    const grantedToday = allInterns.filter((i) => i.qboxGrantedAt && new Date(i.qboxGrantedAt).toDateString() === today).length
    return (
      <div className="space-y-5">
        <PageHero
          icon="📚"
          gradient="violet"
          title={t('Выдача доступа в Qbox')}
          subtitle={t('Тренеры отправляют заявки на стажёров. Найдите стажёра в Qbox по СДН, выдайте доступ к базе знаний и отметьте здесь «Доступ выдан».')}
          tiles={[
            { icon: '⏳', accent: 'bg-warning-500/40', label: t('Ждут выдачи'), value: c.requested },
            { icon: '✅', accent: 'bg-success-500/40', label: t('Выдано сегодня'), value: grantedToday },
            { icon: '👥', accent: 'bg-violet-400/40', label: t('Выдано всего'), value: c.granted },
          ]}
        >
          {openQbox}
        </PageHero>
        <OperatorQueue groups={activeGroups} interns={allInterns} trainers={trainers} patchIntern={patchIntern} currentTrainer={currentTrainer} />
      </div>
    )
  }

  // Обычный тренер видит только свои группы. Главный тренер выбирает, чьи группы смотреть — по одному тренеру.
  const allStarted = activeVisibleGroups(groups, currentTrainer).filter(qboxGroupStarted).sort(compareGroupsFresh)
  const trainersWithGroups = trainers
    .filter((tr) => allStarted.some((g) => g.ownerId === tr.id))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'))
  const defaultTrainerId = trainersWithGroups.some((tr) => tr.id === currentTrainer?.id) ? currentTrainer.id : trainersWithGroups[0]?.id
  const viewedTrainerId = admin ? (trainersWithGroups.some((tr) => tr.id === pickedTrainerId) ? pickedTrainerId : defaultTrainerId) : currentTrainer?.id
  const startedGroups = allStarted.filter((g) => g.ownerId === viewedTrainerId)
  const c = qboxCounts(startedGroups, allInterns)

  return (
    <div className="space-y-5">
      <PageHero
        icon="📚"
        gradient="violet"
        title={t('Доступ Qbox')}
        subtitle={t(
          'Вход в базу знаний Qbox — это СДН стажёра, его выдаёт руководитель. Внесите СДН каждому стажёру и отправьте заявку — доступ выдаст {name}.',
          { name: operatorName || t('ответственный за Qbox') },
        )}
        tiles={[
          { icon: '👥', accent: 'bg-violet-400/40', label: t('Стажёров'), value: c.total },
          { icon: '⚠', accent: 'bg-danger-500/40', label: t('Нет СДН'), value: c.nosdn },
          { icon: '📨', accent: 'bg-warning-500/40', label: t('Заявка не отправлена'), value: c.ready },
          { icon: '✅', accent: 'bg-success-500/40', label: t('Доступ выдан'), value: `${c.granted} / ${c.total}` },
        ]}
      >
        {openQbox}
      </PageHero>

      {admin && <TrainerControl rows={qboxByTrainer(activeGroups, allInterns, trainers)} />}
      {admin && <OperatorQueue groups={activeGroups} interns={allInterns} trainers={trainers} patchIntern={patchIntern} currentTrainer={currentTrainer} />}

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
            // Вносить СДН и отправлять заявку может тренер группы, а также главный тренер.
            const canEdit = admin || group.ownerId === currentTrainer?.id
            const groupSearch = searchByGroup[group.id] || ''
            const visibleInterns = filterInternsBySearch(interns, groupSearch)
            const gc = qboxCounts([group], allInterns)
            const ready = interns.filter((i) => qboxStage(i) === 'ready')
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
                      {gc.nosdn > 0 && <span className={'px-2.5 py-1 rounded-full font-semibold ' + STAGE_CHIP.nosdn}>⚠ {t('Нет СДН')}: {gc.nosdn}</span>}
                      {gc.ready > 0 && <span className={'px-2.5 py-1 rounded-full font-semibold ' + STAGE_CHIP.ready}>📨 {t('Заявка не отправлена')}: {gc.ready}</span>}
                      {gc.requested > 0 && <span className={'px-2.5 py-1 rounded-full font-semibold ' + STAGE_CHIP.requested}>⏳ {t('Ждёт выдачи')}: {gc.requested}</span>}
                    </div>
                  </div>
                  <div className="w-40 space-y-1">
                    <div className="text-xs text-navy-500 dark:text-navy-400">
                      ✅ {t('Доступ выдан')}: <span className="font-bold text-success-600">{gc.granted}/{interns.length}</span>
                    </div>
                    <MiniBar value={gc.granted} total={interns.length} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canEdit && (
                      <button
                        onClick={() => sendRequest(ready)}
                        disabled={ready.length === 0}
                        title={ready.length ? t('Заявку увидит {name} в своём кабинете', { name: operatorName || t('ответственный за Qbox') }) : t('Нет стажёров с СДН, по которым заявка ещё не отправлена')}
                        className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-warning-500 text-white hover:bg-warning-600 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        📨 {t('Отправить заявку')} {ready.length > 0 ? `(${ready.length})` : ''}
                      </button>
                    )}
                    <button
                      onClick={() => downloadQboxList(interns, { groups, trainers, fileName: `Qbox — ${group.name}` })}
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
                    {canEdit && gc.nosdn > 0 && (
                      <p className="text-xs text-navy-500 dark:text-navy-400">
                        💡 {t('СДН выдаёт руководитель стажёра — его контакт указан в строке. Логин и пароль СДН — это и вход в Qbox; пароль сюда вносить не нужно.')}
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
                                <th className="py-2 pr-3 font-semibold">{t('ФИО')}</th>
                                <th className="py-2 pr-3 font-semibold">{t('Подразделение')}</th>
                                <th className="py-2 pr-3 font-semibold">{t('Город/район')}</th>
                                <th className="py-2 pr-3 font-semibold">{t('Руководитель')}</th>
                                <th className="py-2 pr-3 font-semibold">{t('СДН')}</th>
                                <th className="py-2 pr-3 font-semibold">{t('Доступ в Qbox')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visibleInterns.length === 0 && (
                                <tr>
                                  <td colSpan={7} className="py-4 text-center text-navy-400 dark:text-navy-500">
                                    {t('Совпадений не найдено')}
                                  </td>
                                </tr>
                              )}
                              {visibleInterns.map((i) => {
                                const stage = qboxStage(i)
                                return (
                                  <tr
                                    key={i.id}
                                    className={
                                      'border-b border-navy-50 dark:border-navy-800 last:border-0 hover:bg-navy-50/60 dark:hover:bg-navy-800/40 ' +
                                      (stage === 'nosdn' || stage === 'ready' ? 'bg-warning-50/40 dark:bg-warning-500/5' : '')
                                    }
                                  >
                                    <td className="py-1.5 pr-3">
                                      <span className="inline-grid place-items-center w-7 h-7 rounded-full bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300 text-xs font-bold">
                                        {numberOf.get(i.id)}
                                      </span>
                                    </td>
                                    <td className="py-1.5 pr-3 whitespace-nowrap font-medium">{fullName(i)}</td>
                                    <td className="py-1.5 pr-3 whitespace-nowrap">{i.department}</td>
                                    <td className="py-1.5 pr-3 whitespace-nowrap">{i.city}</td>
                                    <td className="py-1.5 pr-3 text-xs">
                                      <div>{i.managerName}</div>
                                      <div className="text-navy-400">{i.managerContact}</div>
                                    </td>
                                    <td className="py-1.5 pr-3">
                                      {canEdit && stage !== 'granted' ? (
                                        <input
                                          className="field-input min-w-[150px] font-mono"
                                          value={i.sdn ?? i.qboxLogin ?? ''}
                                          placeholder={t('СДН стажёра')}
                                          onChange={(e) => patchIntern(i.id, { sdn: e.target.value })}
                                        />
                                      ) : (
                                        <span className="font-mono">{qboxSdn(i) || <span className="text-navy-400">—</span>}</span>
                                      )}
                                    </td>
                                    <td className="py-1.5 pr-3">
                                      <StageChip intern={i} />
                                      {!qboxGranted(i) && i.qboxMissingReason && (
                                        <div className="mt-1 text-xs text-navy-500 dark:text-navy-400 max-w-[260px]" title={t('Причина, указанная на экзамене')}>💬 {i.qboxMissingReason}</div>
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
