import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStore } from '../../store/StoreContext.jsx'
import { activeVisibleGroups, isTrainerAdmin } from '../../lib/roles'
import {
  EXAM_QUESTION_COUNT,
  emptyExamAnswers,
  getExamAnswers,
  getRetakeAnswers,
  getExamQuestions,
  getRetakeQuestions,
  getQuestionBank,
  drawExamQuestions,
  drawRetakeQuestions,
  examStarted,
  examCorrectCount,
  examPercent,
  getInternExamStatus,
  isInternResolved,
  getWeakTopics,
  hasExamNotice,
} from '../../lib/exam'
import { downloadGroupReport } from '../../lib/examReport'
import { QBOX_REASON_PRESETS, QBOX_STAGE_LABEL, qboxGranted, qboxGroupStarted, qboxNeedsReason, qboxStage } from '../../lib/qbox'
import { filterInternsBySearch } from '../../lib/internSearch'
import ExamAnswerList from '../../components/ExamAnswerList.jsx'
import Avatar from '../../components/Avatar.jsx'
import { readQuestionsFromFile } from '../../lib/questionBankFile'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'
import { fireConfetti } from '../../lib/confetti'
import { EmptyNote } from '../../components/ui/Page.jsx'

function nextAnswerState(value) {
  if (value === null || value === undefined) return true
  if (value === true) return false
  return null
}

export default function ExamTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { settings, interns: allInterns, trainers } = data
  const [endingId, setEndingId] = useState(null)
  const [endComment, setEndComment] = useState('')
  const [trainingId, setTrainingId] = useState(null)
  const [trainingComment, setTrainingComment] = useState('')
  const [params] = useSearchParams()
  const [pickedGroupId, setPickedGroupId] = useState(() => params.get('group'))
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [archivingId, setArchivingId] = useState(null)
  const admin = isTrainerAdmin(currentTrainer)
  const bank = getQuestionBank(settings)
  const [bankMessage, setBankMessage] = useState(null)
  const [showBank, setShowBank] = useState(false)
  const [showRules, setShowRules] = useState(false)
  // Открытая карточка стажёра и порядок списка, из которого её открыли (для ← →).
  const [opened, setOpened] = useState({ id: null, list: [] })
  const openedIntern = opened.id ? allInterns.find((i) => i.id === opened.id) : null
  const openedList = opened.list
  const openedIdx = openedList.indexOf(opened.id)

  function openIntern(id, list) {
    setOpened({ id, list })
  }

  const closeIntern = useCallback(() => {
    setOpened({ id: null, list: [] })
    setEndingId(null)
    setTrainingId(null)
  }, [])

  const stepIntern = useCallback((dir) => {
    setOpened((o) => {
      const idx = o.list.indexOf(o.id) + dir
      if (idx < 0 || idx >= o.list.length) return o
      return { ...o, id: o.list[idx] }
    })
    setEndingId(null)
    setTrainingId(null)
  }, [])

  async function uploadBank(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const questions = await readQuestionsFromFile(file)
      if (questions.length === 0) {
        setBankMessage({ error: true, text: msg('В файле не найдено ни одного вопроса — вопросы должны быть в первом столбце.') })
        return
      }
      patchSettings({ examQuestionBank: questions })
      setBankMessage({
        error: false,
        text: msg('Загружено вопросов: {n} (из файла «{file}»).'),
        params: { n: questions.length, file: file.name },
      })
    } catch {
      setBankMessage({ error: true, text: msg('Не удалось прочитать файл. Загрузите файл Excel (.xlsx).') })
    }
  }

  function assignQuestions(internId) {
    patchInternField(internId, 'examQuestions', drawExamQuestions(bank))
  }

  function patchRetakeQuestion(internId, questionIdx, text) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => {
        if (i.id !== internId) return i
        const nextQuestions = getRetakeQuestions(i).slice()
        nextQuestions[questionIdx] = text
        return { ...i, examRetakeQuestions: nextQuestions }
      }),
    }))
  }

  const myGroups = activeVisibleGroups(data.groups, currentTrainer).sort(
    compareGroupsFresh,
  )

  function patchSettings(patch) {
    update((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
  }

  function patchInternField(internId, field, value) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === internId ? { ...i, [field]: value } : i)),
    }))
  }

  function patchInternQuestion(internId, questionIdx, text) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => {
        if (i.id !== internId) return i
        const nextQuestions = getExamQuestions(i).slice()
        nextQuestions[questionIdx] = text
        return { ...i, examQuestions: nextQuestions }
      }),
    }))
  }

  function toggleAnswer(internId, field, questionIdx) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => {
        if (i.id !== internId) return i
        const current = field === 'examAnswers' ? getExamAnswers(i) : i.examRetakeAnswers || emptyExamAnswers()
        const nextAnswers = current.slice()
        nextAnswers[questionIdx] = nextAnswerState(current[questionIdx])
        return { ...i, [field]: nextAnswers }
      }),
    }))
  }

  function sendToRetake(internId) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId
          ? {
              ...i,
              examRetakeAnswers: emptyExamAnswers(),
              examRetakeQuestions: drawRetakeQuestions(i, bank),
              examFinalOutcome: null,
            }
          : i,
      ),
    }))
  }

  function setFinalOutcome(internId, outcome, comment) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, examFinalOutcome: outcome, examFinalComment: comment ?? i.examFinalComment ?? '' } : i,
      ),
    }))
  }

  function startEnding(internId) {
    setEndingId(internId)
    setEndComment('')
  }

  function cancelEnding() {
    setEndingId(null)
    setEndComment('')
  }

  function confirmEnding(internId) {
    if (!endComment.trim()) return
    setFinalOutcome(internId, 'ended', endComment.trim())
    setEndingId(null)
    setEndComment('')
  }

  function startTraining(intern) {
    const weakTopics = getWeakTopics(intern)
    const suggestion = weakTopics.length > 0 ? `Повторить темы (неверные ответы на экзамене): ${weakTopics.join('; ')}` : ''
    setTrainingId(intern.id)
    setTrainingComment(suggestion)
  }

  function cancelTraining() {
    setTrainingId(null)
    setTrainingComment('')
  }

  function confirmTraining(internId) {
    if (!trainingComment.trim()) return
    setFinalOutcome(internId, 'training', trainingComment.trim())
    setTrainingId(null)
    setTrainingComment('')
  }

  function archiveGroup(groupId) {
    setArchivingId(null)
    fireConfetti({ big: true })
    update((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, archived: true, archivedAt: new Date().toISOString().slice(0, 10) } : g,
      ),
    }), { label: `Группа «${data.groups.find((g) => g.id === groupId)?.name || '—'}» отправлена в архив` })
  }

  const group = myGroups.find((g) => g.id === pickedGroupId) || myGroups[0] || null
  const owner = group ? trainers.find((tr) => tr.id === group.ownerId) : null
  const groupInterns = group ? allInterns.filter((i) => i.groupId === group.id) : []
  const interns = groupInterns
    .filter((i) => !i.withdrawn)
    .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
  const statuses = new Map(interns.map((i) => [i.id, getInternExamStatus(i)]))
  const bucketCounts = { all: interns.length, todo: 0, retake: 0, passed: 0, out: 0 }
  interns.forEach((i) => bucketCounts[statusBucket(statuses.get(i.id))]++)
  const allResolved = interns.length > 0 && interns.every((i) => isInternResolved(statuses.get(i.id)))
  const withdrawnCount = groupInterns.length - interns.length
  const visibleInterns = filterInternsBySearch(interns, search).filter(
    (i) => filter === 'all' || statusBucket(statuses.get(i.id)) === filter,
  )

  // Немного радости: конфетти, когда стажёр только что сдал экзамен и когда вся группа получила итог.
  // Сравниваем с прошлым состоянием той же группы — при открытии раздела или смене группы ничего не взрывается.
  const [cheer, setCheer] = useState(null)
  const prevRef = useRef({ groupId: null, passed: new Set(), allResolved: false })
  const passedKey = interns
    .filter((i) => statuses.get(i.id)?.code === 'passed')
    .map((i) => i.id)
    .join(',')
  useEffect(() => {
    const prev = prevRef.current
    const passedNow = new Set(passedKey ? passedKey.split(',') : [])
    if (group && prev.groupId === group.id) {
      const fresh = [...passedNow].filter((id) => !prev.passed.has(id))
      if (allResolved && !prev.allResolved) {
        fireConfetti({ big: true })
        setCheer({ icon: '🎓', text: msg('Вся группа получила итог экзамена!') })
      } else if (fresh.length > 0) {
        const who = interns.find((i) => i.id === fresh[0])
        fireConfetti()
        setCheer({ icon: '🏆', text: msg('{name} сдал(а) экзамен!'), name: who ? `${who.lastName} ${who.firstName}` : '' })
      }
    }
    prevRef.current = { groupId: group?.id || null, passed: passedNow, allResolved }
  }, [group?.id, passedKey, allResolved]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cheer) return
    const timer = setTimeout(() => setCheer(null), 3500)
    return () => clearTimeout(timer)
  }, [cheer])

  return (
    <div className="space-y-5">
      {cheer && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[10000] animate-pop" role="status">
          <div className="flex items-center gap-3 rounded-2xl bg-white dark:bg-navy-800 shadow-2xl ring-1 ring-success-500/30 px-5 py-3">
            <span className="text-2xl">{cheer.icon}</span>
            <span className="font-semibold text-success-600 dark:text-success-500">{t(cheer.text, { name: cheer.name })}</span>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t('Итоговый экзамен')}</h1>
        {myGroups.length > 0 && (
          <select
            className="field-input max-w-md"
            value={group?.id || ''}
            onChange={(e) => {
              setPickedGroupId(e.target.value)
              setFilter('all')
              setArchivingId(null)
            }}
          >
            {myGroups.map((g) => {
              const o = trainers.find((tr) => tr.id === g.ownerId)
              return (
                <option key={g.id} value={g.id}>
                  {g.name} — {o ? o.name : t('без тренера')}
                </option>
              )
            })}
          </select>
        )}
      </div>

      {/* Банк вопросов и правила — компактно, раскрываются по кнопке */}
      <div className="grid md:grid-cols-2 gap-3">
        <div className="card p-4 space-y-3 border-l-4 border-l-violet-500">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-xl grid place-items-center text-xl bg-violet-50 dark:bg-violet-500/15">📚</span>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold">{t('Банк вопросов')}</h2>
              <p className="text-xs text-navy-500 dark:text-navy-400">
                {bank.length > 0 ? t('В банке {n} вопросов.', { n: bank.length }) : t('Банк вопросов пока пуст.')}{' '}
                {t('Каждому стажёру — {n} случайных.', { n: EXAM_QUESTION_COUNT })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="btn-primary text-xs px-3 py-1.5 cursor-pointer">
              ⬆ {bank.length > 0 ? t('Загрузить новый файл') : t('Загрузить файл')}
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={uploadBank} />
            </label>
            {bank.length > 0 && (
              <button onClick={() => setShowBank((v) => !v)} className="btn-secondary text-xs px-3 py-1.5">
                {showBank ? t('Скрыть вопросы') : t('Показать вопросы')}
              </button>
            )}
          </div>
          {bankMessage && (
            <p className={'text-xs ' + (bankMessage.error ? 'text-danger-500' : 'text-success-600 dark:text-success-400')}>
              {t(bankMessage.text, bankMessage.params)}
            </p>
          )}
          {bank.length > 0 && bank.length < EXAM_QUESTION_COUNT && (
            <p className="text-xs text-warning-600 dark:text-warning-500">
              {t('Для выдачи нужно хотя бы {n} вопросов в банке.', { n: EXAM_QUESTION_COUNT })}
            </p>
          )}
          {showBank && (
            <div className="space-y-2 animate-fadein">
              <p className="text-xs text-navy-400 dark:text-navy-500">
                {t('Файл Excel: один вопрос в строке, в первом столбце. Новый файл полностью заменяет прежний список.')}
              </p>
              <ol className="list-decimal pl-6 text-sm space-y-0.5 max-h-72 overflow-y-auto">
                {bank.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="card p-4 space-y-3 border-l-4 border-l-sky-500">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-xl grid place-items-center text-xl bg-sky-50 dark:bg-sky-500/15">📜</span>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold">{t('Правила экзамена')}</h2>
              <p className="text-xs text-navy-500 dark:text-navy-400">
                {t('При пересдаче неверные вопросы повторяются, верные заменяются новыми.')}
              </p>
            </div>
          </div>
          <button onClick={() => setShowRules((v) => !v)} className="btn-secondary text-xs px-3 py-1.5">
            {showRules ? t('Скрыть правила') : t('Показать правила')}
          </button>
          {!showRules ? null : admin ? (
            <textarea
              className="field-input min-h-[160px] font-mono text-sm animate-fadein"
              value={settings.examRules}
              onChange={(e) => patchSettings({ examRules: e.target.value })}
            />
          ) : (
            <div className="animate-fadein space-y-1">
              <p className="text-sm whitespace-pre-wrap text-navy-700 dark:text-navy-200">{settings.examRules}</p>
              <p className="text-xs text-navy-400 dark:text-navy-500">{t('Редактировать правила может только главный логин.')}</p>
            </div>
          )}
        </div>
      </div>

      {!group ? (
        <p className="text-navy-400 dark:text-navy-500">{t('Сначала создайте группу во вкладке «Настройки сбора».')}</p>
      ) : (
        <>
          {/* Шапка группы — как в «Списке стажёров» */}
          <div className="relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white bg-gradient-to-br from-navy-800 via-violet-600 to-sky-500 shadow-lg">
            <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-white/10" />
            <div className="absolute right-28 -bottom-20 w-40 h-40 rounded-full bg-violet-300/20" />
            <div className="relative space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-white/70">🎓 {t('Итоговый экзамен')}</div>
                  <h2 className="text-lg sm:text-xl font-bold font-display">
                    {group.name}
                    {owner && <span className="text-sm font-normal text-white/75"> · {owner.name}</span>}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => downloadGroupReport(group, groupInterns, trainers)}
                    disabled={groupInterns.length === 0}
                    className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-white/15 hover:bg-white/25 border border-white/20 disabled:opacity-40"
                  >
                    ⬇ {t('Выгрузить отчёт')}
                  </button>
                  <button
                    onClick={() => setArchivingId(group.id)}
                    disabled={!allResolved}
                    title={allResolved ? '' : t('Доступно, когда по каждому стажёру принято итоговое решение')}
                    className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-white text-navy-800 hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    📦 {t('Отправить в архив')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <HeroTile icon="👥" accent="bg-sky-400/30" label={t('Всего стажёров:')} value={interns.length}
                  note={withdrawnCount > 0 ? t('(+{n} отказались)', { n: withdrawnCount }) : null} />
                <HeroTile icon="🏆" accent="bg-success-500/40" label={t('Сдали:')} value={bucketCounts.passed} />
                <HeroTile icon="⏳" accent="bg-warning-500/40" label={t('В процессе:')} value={bucketCounts.todo + bucketCounts.retake} />
                <HeroTile icon="🚫" accent="bg-danger-500/40" label={t('Не прошли программу:')} value={bucketCounts.out} />
              </div>

              {interns.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex h-2.5 rounded-full overflow-hidden bg-white/15">
                    {BUCKETS.filter((b) => b.key !== 'all').map((b) => (
                      <div
                        key={b.key}
                        className={b.bar}
                        style={{ width: `${(bucketCounts[b.key] / interns.length) * 100}%` }}
                        title={`${t(b.label)}: ${bucketCounts[b.key]}`}
                      />
                    ))}
                  </div>
                  <div className="text-xs text-white/80">
                    {allResolved
                      ? '✨ ' + t('По всем стажёрам принято решение — группу можно отправить в архив.')
                      : t('Решение принято по {n} из {total} стажёров.', {
                          n: bucketCounts.passed + bucketCounts.out,
                          total: interns.length,
                        })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {archivingId === group.id && (
            <div className="card p-4 flex flex-wrap items-center gap-3 text-sm border-sky-200 dark:border-sky-500/30 animate-fadein">
              <span className="font-semibold flex-1 min-w-[220px]">
                📦 {t('Отправить группу в архив? Она пропадёт из активных, но данные сохранятся в разделе «Архив».')}
              </span>
              <button onClick={() => archiveGroup(group.id)} className="btn-primary text-sm">
                {t('Да, в архив')}
              </button>
              <button onClick={() => setArchivingId(null)} className="btn-secondary text-sm">
                {t('Отмена')}
              </button>
            </div>
          )}

          {interns.length === 0 ? (
            <EmptyNote icon="🧑‍🎓">{t('В группе пока нет стажёров.')}</EmptyNote>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {BUCKETS.map((b) => {
                    const active = filter === b.key
                    return (
                      <button
                        key={b.key}
                        onClick={() => setFilter(b.key)}
                        className={
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold transition-all ' +
                          (active ? b.on + ' shadow-sm' : 'bg-white text-navy-600 border border-navy-100 hover:border-navy-300 dark:bg-navy-900 dark:text-navy-300 dark:border-navy-700')
                        }
                      >
                        <span>{b.icon}</span>
                        {t(b.label)}
                        <span className={'min-w-[20px] px-1.5 rounded-full text-[11px] ' + (active ? 'bg-white/25' : 'bg-navy-100 dark:bg-navy-800')}>
                          {bucketCounts[b.key]}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="relative w-full sm:w-72">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400 pointer-events-none">🔍</span>
                  <input
                    className="field-input !pl-9"
                    placeholder={t('Поиск по ФИО, email, телефону...')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <p className="text-sm text-navy-500 dark:text-navy-400">
                {t('Нажмите на стажёра, чтобы выдать вопросы и отметить ответы.')}
              </p>

              {visibleInterns.length === 0 ? (
                <EmptyNote icon="🔍">{t('Совпадений не найдено.')}</EmptyNote>
              ) : (
                <div className="space-y-2">
                  {visibleInterns.map((i, n) => {
                    const status = statuses.get(i.id)
                    const bucket = BUCKETS.find((b) => b.key === statusBucket(status))
                    const first = getExamAnswers(i)
                    const retake = getRetakeAnswers(i)
                    const noQuestions = !getExamQuestions(i).some((q) => q.trim())
                    return (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => openIntern(i.id, visibleInterns.map((x) => x.id))}
                        className={
                          'w-full text-left flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3 rounded-2xl border border-l-4 bg-white dark:bg-navy-900 border-navy-100 dark:border-navy-800 hover:shadow-md hover:-translate-y-0.5 transition-all group ' +
                          bucket.stripe
                        }
                      >
                        <span className="w-6 text-xs font-semibold text-navy-300 dark:text-navy-600 text-right">{n + 1}</span>
                        <Avatar name={`${i.firstName} ${i.lastName}`} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold truncate group-hover:text-sky-600 dark:group-hover:text-sky-400">
                            {i.lastName} {i.firstName}
                          </span>
                          <span className="block text-xs text-navy-400 dark:text-navy-500 truncate">
                            {[i.department, i.city].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </span>
                        {noQuestions && status.code === 'ungraded' && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-500 whitespace-nowrap">
                            🎲 {t('вопросы не выданы')}
                          </span>
                        )}
                        {qboxNeedsReason(i) && !examStarted(first) && qboxGroupStarted(data.groups.find((g) => g.id === i.groupId) || {}) && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-danger-50 text-danger-600 dark:bg-danger-500/10 dark:text-danger-500 whitespace-nowrap" title={t('Нет доступа в Qbox — перед экзаменом укажите причину')}>
                            🗝 {t('нет Qbox')}
                          </span>
                        )}
                        <ScoreCell label={t('Попытка 1')} answers={first} />
                        <ScoreCell label={t('Пересдача')} answers={retake} />
                        <span className="sm:w-52 shrink-0 sm:text-right">
                          <span className={'inline-block px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ' + status.cls}>
                            {t(status.label)}
                          </span>
                        </span>
                        <span className="hidden sm:block text-navy-300 group-hover:text-sky-500 text-xl leading-none">›</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {openedIntern && (
        <InternModal
          intern={openedIntern}
          group={data.groups.find((g) => g.id === openedIntern.groupId)}
          trainers={trainers}
          position={openedIdx}
          total={openedList.length}
          onPrev={() => stepIntern(-1)}
          onNext={() => stepIntern(1)}
          onClose={closeIntern}
        >
          {(() => {
                    const i = openedIntern
                    const status = getInternExamStatus(i)
                    const questions = getExamQuestions(i)
                    const first = getExamAnswers(i)
                    const retake = getRetakeAnswers(i)
                    const canEnd = status.code === 'failed' || status.code === 'retake_failed'
                    // Нет доступа в Qbox и не указана причина — экзамен не начинаем (уже начатые не блокируем).
                    // Доступ в Qbox нужен после начала обучения — в группах, где ещё идёт сбор анкет, не спрашиваем.
                    const qboxRelevant = qboxGroupStarted(data.groups.find((g) => g.id === i.groupId) || {})
                    const qboxBlocked = qboxRelevant && qboxNeedsReason(i) && !examStarted(first) && !retake

                    return (
                      <div className="space-y-4">

                        {qboxRelevant && !qboxGranted(i) && (
                          <div className={'rounded-xl border p-3 space-y-2 ' + (qboxBlocked ? 'border-danger-300 bg-danger-50/60 dark:border-danger-500/40 dark:bg-danger-500/5' : 'border-warning-300 bg-warning-50/60 dark:border-warning-500/30 dark:bg-warning-500/5')}>
                            <div className="text-sm font-semibold">
                              🗝 {t('У стажёра нет доступа в Qbox')} · <span className="font-normal">{t(QBOX_STAGE_LABEL[qboxStage(i)])}</span>
                            </div>
                            <div className="text-xs text-navy-500 dark:text-navy-400">
                              {t('Укажите причину, почему нет СДН и доступа в Qbox. Без причины экзамен не начать.')}
                            </div>
                            <textarea
                              rows={2}
                              className="field-input text-sm"
                              value={i.qboxMissingReason || ''}
                              placeholder={t('Причина отсутствия доступа в Qbox')}
                              onChange={(e) => patchInternField(i.id, 'qboxMissingReason', e.target.value)}
                            />
                            <div className="flex flex-wrap gap-1.5">
                              {QBOX_REASON_PRESETS.map((r) => (
                                <button key={r} type="button" onClick={() => patchInternField(i.id, 'qboxMissingReason', t(r))} className="px-2 py-0.5 rounded-full text-xs border border-navy-200 dark:border-navy-700 hover:bg-white dark:hover:bg-navy-800">
                                  {t(r)}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {hasExamNotice(status) && (
                          <Link to={`/certificate/${i.id}`} target="_blank" rel="noreferrer" className="btn-secondary text-xs px-3 py-1.5 inline-flex">
                            {status.code === 'passed' ? t('🎓 Уведомление о завершении') : t('📄 Уведомление о результате')}
                          </Link>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-400 dark:text-navy-500">
                            <span>
                              {t('Первая попытка')} · {examCorrectCount(first)}/{EXAM_QUESTION_COUNT} ({examPercent(first)}%)
                            </span>
                            <input
                              type="date"
                              className="field-input text-xs py-0.5 px-1.5 normal-case font-normal tracking-normal w-auto"
                              value={i.examDate || ''}
                              onChange={(e) => patchInternField(i.id, 'examDate', e.target.value)}
                            />
                            {!retake && !examStarted(first) && bank.length >= EXAM_QUESTION_COUNT && !qboxBlocked && (
                              <button
                                onClick={() => assignQuestions(i.id)}
                                className="btn-primary text-xs px-3 py-1 normal-case tracking-normal"
                              >
                                {questions.some((q) => q.trim()) ? t('🎲 Выдать другие вопросы') : t('🎲 Выдать вопросы')}
                              </button>
                            )}
                          </div>
                          {qboxBlocked && (
                            <p className="text-xs font-semibold text-danger-600 dark:text-danger-500">🔒 {t('Сначала укажите причину отсутствия доступа в Qbox')}</p>
                          )}
                          <ExamAnswerList
                            questions={questions}
                            answers={first}
                            onToggle={(qIdx) => !qboxBlocked && toggleAnswer(i.id, 'examAnswers', qIdx)}
                            onQuestionChange={(qIdx, text) => patchInternQuestion(i.id, qIdx, text)}
                          />
                        </div>

                        {retake && (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-400 dark:text-navy-500">
                              <span>
                                {t('Пересдача')} · {examCorrectCount(retake)}/{EXAM_QUESTION_COUNT} ({examPercent(retake)}%)
                              </span>
                              <input
                                type="date"
                                className="field-input text-xs py-0.5 px-1.5 normal-case font-normal tracking-normal w-auto"
                                value={i.examRetakeDate || ''}
                                onChange={(e) => patchInternField(i.id, 'examRetakeDate', e.target.value)}
                              />
                            </div>
                            <ExamAnswerList
                              questions={getRetakeQuestions(i)}
                              answers={retake}
                              onToggle={(qIdx) => toggleAnswer(i.id, 'examRetakeAnswers', qIdx)}
                              onQuestionChange={(qIdx, text) => patchRetakeQuestion(i.id, qIdx, text)}
                            />
                          </div>
                        )}

                        {i.examFinalComment && (status.code === 'ended' || status.code === 'training') && (
                          <div className="text-sm bg-navy-50 dark:bg-navy-800 rounded-lg p-3">
                            <span className="font-medium">
                              {status.code === 'training' ? t('Рекомендации к доп. обучению:') : t('Комментарий завершения:')}{' '}
                            </span>
                            {i.examFinalComment}
                          </div>
                        )}

                        {status.code === 'failed' && (
                          <button onClick={() => sendToRetake(i.id)} className="btn-secondary text-sm">
                            {t('Отправить на пересдачу')}
                          </button>
                        )}

                        {status.code === 'retake_failed' && trainingId !== i.id && (
                          <button onClick={() => startTraining(i)} className="btn-secondary text-sm">
                            {t('Направить на доп. обучение')}
                          </button>
                        )}

                        {trainingId === i.id && (
                          <div className="space-y-2 border border-warning-500/30 bg-warning-50 dark:bg-warning-500/10 rounded-lg p-3">
                            <label className="field-label">
                              {t('Рекомендации к доп. обучению (обязательно, будут видны стажёру в уведомлении) — какие вопросы не сдал и на чём делать акцент при повторном обучении')}
                            </label>
                            <textarea
                              className="field-input min-h-[80px]"
                              value={trainingComment}
                              onChange={(e) => setTrainingComment(e.target.value)}
                              placeholder={t('Укажите, какие темы повторить и на что обратить внимание')}
                              autoFocus
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => confirmTraining(i.id)}
                                disabled={!trainingComment.trim()}
                                className="btn-secondary text-sm"
                              >
                                {t('Подтвердить направление')}
                              </button>
                              <button onClick={cancelTraining} className="btn-secondary text-sm">
                                {t('Отмена')}
                              </button>
                            </div>
                          </div>
                        )}

                        {canEnd && endingId !== i.id && (
                          <button onClick={() => startEnding(i.id)} className="btn-danger text-sm">
                            {t('Завершение экзамена')}
                          </button>
                        )}

                        {endingId === i.id && (
                          <div className="space-y-2 border border-danger-500/30 bg-danger-50 dark:bg-danger-500/10 rounded-lg p-3">
                            <label className="field-label">
                              {t('Комментарий к завершению экзамена (обязательно, будет виден стажёру и всем в прогрессе)')}
                            </label>
                            <textarea
                              className="field-input min-h-[80px]"
                              value={endComment}
                              onChange={(e) => setEndComment(e.target.value)}
                              placeholder={t('Укажите причину завершения экзамена')}
                              autoFocus
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => confirmEnding(i.id)}
                                disabled={!endComment.trim()}
                                className="btn-danger text-sm"
                              >
                                {t('Подтвердить завершение')}
                              </button>
                              <button onClick={cancelEnding} className="btn-secondary text-sm">
                                {t('Отмена')}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
          })()}
        </InternModal>
      )}
    </div>
  )
}

// Статусы экзамена, сведённые в группы для фильтра и цветной полосы в шапке.
const BUCKETS = [
  { key: 'all', icon: '👥', label: msg('Все'), on: 'bg-navy-700 text-white dark:bg-sky-500 dark:text-navy-950', bar: '', stripe: '' },
  { key: 'todo', icon: '📝', label: msg('Ждут экзамена'), on: 'bg-sky-500 text-white', bar: 'bg-sky-300', stripe: 'border-l-sky-400' },
  { key: 'retake', icon: '🔁', label: msg('Пересдача'), on: 'bg-warning-500 text-white', bar: 'bg-warning-500', stripe: 'border-l-warning-500' },
  { key: 'passed', icon: '🏆', label: msg('Сдали'), on: 'bg-success-500 text-white', bar: 'bg-success-500', stripe: 'border-l-success-500' },
  { key: 'out', icon: '🚫', label: msg('Не прошли'), on: 'bg-danger-500 text-white', bar: 'bg-danger-500', stripe: 'border-l-danger-500' },
]

function statusBucket(status) {
  switch (status.code) {
    case 'passed':
      return 'passed'
    case 'ended':
    case 'training':
      return 'out'
    case 'failed':
    case 'retake_pending':
    case 'retake_failed':
      return 'retake'
    default:
      return 'todo'
  }
}

function HeroTile({ icon, label, value, accent, note }) {
  return (
    <div className="rounded-xl bg-white/10 backdrop-blur-sm p-3 border border-white/10">
      <div className="flex items-center gap-2 text-xs text-white/75">
        <span className={'w-6 h-6 rounded-lg grid place-items-center text-sm ' + accent}>{icon}</span>
        {label.replace(/:$/, '')}
      </div>
      <div className="mt-1.5 text-2xl font-bold font-display">
        {value}
        {note && <span className="text-xs font-normal text-white/70"> {note}</span>}
      </div>
    </div>
  )
}

// Результат попытки: «8/10» и мини-полоска. Зелёный — сдано (от 90%), красный — нет.
function ScoreCell({ label, answers }) {
  const started = answers && examStarted(answers)
  const pct = started ? examPercent(answers) : 0
  const ok = pct >= 90
  return (
    <span className="w-20 shrink-0 hidden sm:block" title={label}>
      <span className="block text-[10px] uppercase tracking-wide text-navy-400 dark:text-navy-500">{label}</span>
      {started ? (
        <>
          <span className={'block text-sm font-bold ' + (ok ? 'text-success-600 dark:text-success-400' : 'text-danger-500 dark:text-danger-400')}>
            {examCorrectCount(answers)}/{EXAM_QUESTION_COUNT}
          </span>
          <span className="block h-1 rounded-full bg-navy-100 dark:bg-navy-700 overflow-hidden">
            <span className={'block h-full ' + (ok ? 'bg-success-500' : 'bg-danger-500')} style={{ width: `${pct}%` }} />
          </span>
        </>
      ) : (
        <span className="block text-sm text-navy-300 dark:text-navy-600">—</span>
      )}
    </span>
  )
}

// Карточка стажёра поверх страницы: данные, вопросы экзамена и решения. Листается ← →, закрывается Esc.
function InternModal({ intern, group, trainers, position, total, onPrev, onNext, onClose, children }) {
  const { t } = useI18n()
  const status = getInternExamStatus(intern)
  const trainer = trainers.find((x) => x.id === group?.ownerId)

  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName
      if (e.key === 'Escape') onClose()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowLeft') onPrev()
      if (e.key === 'ArrowRight') onNext()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, onPrev, onNext])

  const facts = [
    [t('Подразделение'), intern.department],
    [t('Должность'), intern.position],
    [t('Регион'), intern.region],
    [t('Город/район'), intern.city],
    [t('Телефон'), intern.phone],
    [t('Почта'), intern.email],
    [t('Руководитель'), [intern.managerName, intern.managerContact].filter(Boolean).join(' · ')],
    [t('Тренер группы'), trainer?.name],
  ].filter(([, v]) => v)

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-0 sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm animate-fadein" onClick={onClose} />
      <div className="relative w-full sm:max-w-3xl h-full sm:h-auto sm:max-h-[92vh] flex flex-col bg-white dark:bg-navy-900 sm:rounded-2xl shadow-2xl overflow-hidden animate-fadein">
        {/* Шапка карточки */}
        <div className="relative bg-gradient-to-br from-navy-700 via-navy-600 to-sky-500 text-white px-5 sm:px-6 pt-5 pb-4 shrink-0">
          <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/10" aria-hidden />
          <div className="relative flex items-start gap-4">
            <div className="w-14 h-14 shrink-0 rounded-2xl bg-white/20 flex items-center justify-center font-display text-2xl font-extrabold">
              {(intern.lastName || '?').charAt(0)}
              {(intern.firstName || '').charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-white/70">{group?.name}</div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                {intern.lastName} {intern.firstName}
              </h2>
              <span className={'inline-block mt-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ' + status.cls}>
                {t(status.label)}
              </span>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-xl leading-none"
              title={t('Закрыть')}
              aria-label={t('Закрыть')}
            >
              ×
            </button>
          </div>
          <div className="relative flex items-center justify-between mt-4 text-sm">
            <button onClick={onPrev} disabled={position <= 0} className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40">
              ← {t('Предыдущий')}
            </button>
            <span className="text-white/80">
              {position + 1} / {total}
            </span>
            <button onClick={onNext} disabled={position >= total - 1} className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40">
              {t('Следующий')} →
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {facts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
              {facts.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-navy-400 dark:text-navy-500">{label}</div>
                  <div className="text-sm font-medium break-words">{value}</div>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-navy-100 dark:border-navy-800 pt-4">{children}</div>
        </div>
      </div>
    </div>
  )
}
