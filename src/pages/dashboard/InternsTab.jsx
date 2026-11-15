import { useMemo, useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { HOMEWORK_STATUSES, KZ_CITIES, DEPARTMENTS, REGIONS } from '../../lib/constants'
import { uid } from '../../store/defaultData'
import { emptyExamAnswers, emptyExamQuestions } from '../../lib/exam'
import { activeVisibleGroups, isTrainerAdmin } from '../../lib/roles'
import { formatDate } from '../../lib/date'
import { computeGroupStats } from '../../lib/groupStats'
import { firstLessonId } from '../../lib/lessons'
import SearchSelect from '../../components/SearchSelect.jsx'
import { copyText } from '../../lib/clipboard'
import { filterInternsBySearch, internMatchesQuery } from '../../lib/internSearch'
import { NAME_FIELDS, properName, withProperNames } from '../../lib/nameCase'
import Avatar from '../../components/Avatar.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'

const EMPTY_MANUAL_FORM = {
  lastName: '',
  firstName: '',
  email: '',
  region: '',
  department: '',
  position: '',
  phone: '',
  managerName: '',
  managerContact: '',
  city: '',
  cityOther: '',
}

const COLUMNS = [
  { key: 'lastName', label: msg('Фамилия') },
  { key: 'firstName', label: msg('Имя') },
  { key: 'email', label: msg('Email') },
  { key: 'region', label: msg('Регион'), options: REGIONS },
  { key: 'department', label: msg('Подразделение') },
  { key: 'position', label: msg('Должность') },
  { key: 'phone', label: msg('Телефон') },
  { key: 'managerName', label: msg('Руководитель') },
  { key: 'managerContact', label: msg('Контакты руководителя') },
  { key: 'city', label: msg('Город/район') },
]

export default function InternsTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { groups, interns, trainers } = data
  const admin = isTrainerAdmin(currentTrainer)
  const sortedGroups = useMemo(
    () => activeVisibleGroups(groups, currentTrainer).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [groups, currentTrainer],
  )
  const [groupId, setGroupId] = useState(sortedGroups[0]?.id || '')
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState(false)
  const [linkCopiedId, setLinkCopiedId] = useState(null)
  const [addingManually, setAddingManually] = useState(false)
  const [manualForm, setManualForm] = useState(EMPTY_MANUAL_FORM)
  const [deletingId, setDeletingId] = useState(null)

  const group = groups.find((g) => g.id === groupId) || null
  const groupInterns = useMemo(() => interns.filter((i) => i.groupId === groupId), [interns, groupId])

  const q = search.trim().toLowerCase()

  const filtered = useMemo(() => filterInternsBySearch(groupInterns, q), [groupInterns, q])

  const visibleInterns = useMemo(() => {
    const ids = new Set(sortedGroups.map((g) => g.id))
    return interns.filter((i) => ids.has(i.groupId))
  }, [interns, sortedGroups])

  const crossMatches = useMemo(() => {
    if (!q) return []
    return visibleInterns.filter((i) => i.groupId !== groupId && internMatchesQuery(i, q)).slice(0, 8)
  }, [visibleInterns, groupId, q])

  function patchIntern(id, patch) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }))
  }

  function deleteIntern(id) {
    const intern = interns.find((i) => i.id === id)
    update((prev) => ({ ...prev, interns: prev.interns.filter((i) => i.id !== id) }), {
      label: `Удалена анкета стажёра ${intern ? `${intern.lastName} ${intern.firstName}` : ''}`.trim(),
    })
    setDeletingId(null)
  }

  function addInternManually(e) {
    e.preventDefault()
    if (!manualForm.lastName.trim() || !manualForm.firstName.trim()) return
    const { cityOther, ...rest } = manualForm
    const now = new Date().toISOString()
    update((prev) => ({
      ...prev,
      interns: [
        ...prev.interns,
        {
          id: uid(),
          ...withProperNames(rest),
          city: manualForm.city === 'Другой' ? cityOther.trim() : manualForm.city,
          groupId,
          attendance: {},
          homework: {},
          comments: {},
          examQuestions: emptyExamQuestions(),
          examAnswers: emptyExamAnswers(),
          createdAt: now,
          addedByTrainer: true,
          joinedAt: now.slice(0, 10),
        },
      ],
    }))
    setManualForm(EMPTY_MANUAL_FORM)
    setAddingManually(false)
  }

  async function copyTable() {
    const header = COLUMNS.map((c) => t(c.label)).join('\t')
    const rows = filtered.map((i) => COLUMNS.map((c) => i[c.key] ?? '').join('\t'))
    const text = [header, ...rows].join('\n')
    const ok = await copyText(text)
    setCopied(ok ? 'success' : 'error')
    setTimeout(() => setCopied(false), 2000)
  }

  async function copyLink(internId) {
    const url = `${window.location.origin}${window.location.pathname}#/progress/${internId}`
    await copyText(url)
    setLinkCopiedId(internId)
    setTimeout(() => setLinkCopiedId(null), 2000)
  }

  if (sortedGroups.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-bold">{t('Список стажёров')}</h1>
        <EmptyState
          icon="👥"
          title={t('Сначала создайте группу')}
          description={t('Группа создаётся во вкладке «Настройки сбора» — после этого здесь появится список её стажёров.')}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t('Список стажёров')}</h1>
        <select className="field-input max-w-md" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          {sortedGroups.map((g) => {
            const owner = trainers.find((t) => t.id === g.ownerId)
            return (
              <option key={g.id} value={g.id}>
                {g.name} — {owner ? owner.name : t('без тренера')} {g.isOpen ? t('(открыта)') : t('(закрыта)')}
              </option>
            )
          })}
        </select>
      </div>

      {group && <GroupSummary group={group} interns={groupInterns} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          className="field-input max-w-xs"
          placeholder={t('Поиск по ФИО, email, телефону...')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-2 shrink-0">
          <button onClick={() => setAddingManually((v) => !v)} className="btn-secondary">
            {addingManually ? t('Отмена') : t('+ Добавить стажёра')}
          </button>
          <button onClick={copyTable} className="btn-secondary">
            {copied === 'success' ? t('Скопировано!') : copied === 'error' ? t('Не удалось скопировать') : t('Копировать таблицу')}
          </button>
        </div>
      </div>

      {addingManually && (
        <form onSubmit={addInternManually} className="card space-y-3">
          <h2 className="font-semibold">{t('Добавить стажёра вручную')}</h2>
          <p className="text-xs text-navy-400 dark:text-navy-500">
            {t('Будет отмечен как добавленный тренером. Посещаемость и ДЗ будут учитываться в сводке группы только начиная с сегодняшней даты — прошедшие занятия на его статистику не повлияют.')}
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="field-label">{t('Фамилия')}</label>
              <input
                className="field-input"
                value={manualForm.lastName}
                onChange={(e) => setManualForm((f) => ({ ...f, lastName: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="field-label">{t('Имя')}</label>
              <input
                className="field-input"
                value={manualForm.firstName}
                onChange={(e) => setManualForm((f) => ({ ...f, firstName: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="field-label">{t('Email')}</label>
              <input
                type="email"
                className="field-input"
                value={manualForm.email}
                onChange={(e) => setManualForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">{t('Регион')}</label>
              <select
                className="field-input"
                value={manualForm.region}
                onChange={(e) => setManualForm((f) => ({ ...f, region: e.target.value }))}
              >
                <option value="">{t('Выберите регион')}</option>
                {REGIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {t(r.label)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">{t('Подразделение')}</label>
              <select
                className="field-input"
                value={manualForm.department}
                onChange={(e) => setManualForm((f) => ({ ...f, department: e.target.value }))}
              >
                <option value="">{t('Выберите подразделение')}</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">{t('Должность')}</label>
              <input
                className="field-input"
                value={manualForm.position}
                onChange={(e) => setManualForm((f) => ({ ...f, position: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">{t('Телефон')}</label>
              <input
                className="field-input"
                value={manualForm.phone}
                onChange={(e) => setManualForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">{t('ФИО руководителя')}</label>
              <input
                className="field-input"
                value={manualForm.managerName}
                onChange={(e) => setManualForm((f) => ({ ...f, managerName: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">{t('Контакты руководителя')}</label>
              <input
                className="field-input"
                value={manualForm.managerContact}
                onChange={(e) => setManualForm((f) => ({ ...f, managerContact: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">{t('Город/район')}</label>
              <SearchSelect
                value={manualForm.city}
                onChange={(city) => setManualForm((f) => ({ ...f, city }))}
                options={KZ_CITIES}
                optionLabel={(city) => (city === 'Другой' ? t('Другой') : city)}
                placeholder={t('Выберите или начните вводить город/район')}
              />
            </div>
            {manualForm.city === 'Другой' && (
              <div>
                <label className="field-label">{t('Укажите город или село')}</label>
                <input
                  className="field-input"
                  value={manualForm.cityOther}
                  onChange={(e) => setManualForm((f) => ({ ...f, cityOther: e.target.value }))}
                />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              {t('Добавить')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingManually(false)
                setManualForm(EMPTY_MANUAL_FORM)
              }}
              className="btn-secondary"
            >
              {t('Отмена')}
            </button>
          </div>
        </form>
      )}

      {crossMatches.length > 0 && (
        <div className="text-sm bg-navy-50 dark:bg-navy-800 rounded-lg p-3 space-y-2">
          <div className="text-xs font-semibold text-navy-500 dark:text-navy-400">{t('Найдено в других группах:')}</div>
          {crossMatches.map((i) => {
            const g = groups.find((gr) => gr.id === i.groupId)
            return (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {i.lastName} {i.firstName} — <span className="text-navy-500 dark:text-navy-400">{g?.name || '—'}</span>
                </span>
                <button
                  className="btn-secondary text-xs px-2 py-1"
                  onClick={() => {
                    setGroupId(i.groupId)
                    setSearch('')
                  }}
                >
                  {t('Показать')}
                </button>
              </div>
            )
          })}
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[1000px]">
          <thead>
            <tr className="text-left text-navy-500 dark:text-navy-400 border-b border-navy-100 dark:border-navy-700">
              {COLUMNS.map((c) => (
                <th key={c.key} className="py-2 pr-3 whitespace-nowrap">
                  {t(c.label)}
                </th>
              ))}
              <th className="py-2 pr-3" />
              <th className="py-2 pr-3" />
              {admin && <th className="py-2 pr-3" />}
            </tr>
          </thead>
          <tbody>
            {filtered.map((intern) => (
              <tr key={intern.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                {COLUMNS.map((c) => (
                  <td key={c.key} className="py-1.5 pr-3">
                    {c.options ? (
                      <select
                        className="field-input min-w-[100px]"
                        value={intern[c.key] ?? ''}
                        onChange={(e) => patchIntern(intern.id, { [c.key]: e.target.value })}
                      >
                        <option value="">—</option>
                        {c.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {t(o.label)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="field-input min-w-[130px]"
                        value={intern[c.key] ?? ''}
                        onChange={(e) => patchIntern(intern.id, { [c.key]: e.target.value })}
                        // ФИО после правки приводится к обычному написанию (заглавная только первая буква).
                        onBlur={(e) => {
                          if (!NAME_FIELDS.includes(c.key)) return
                          const fixed = properName(e.target.value)
                          if (fixed !== e.target.value) patchIntern(intern.id, { [c.key]: fixed })
                        }}
                      />
                    )}
                  </td>
                ))}
                <td className="py-1.5 pr-3 whitespace-nowrap">
                  {intern.addedByTrainer && (
                    <span
                      className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                      title={t('Добавлен тренером') + (intern.joinedAt ? ' · ' + formatDate(intern.joinedAt) : '')}
                    >
                      {t('Добавлен тренером')}
                    </span>
                  )}
                </td>
                <td className="py-1.5 pr-3">
                  <button
                    onClick={() => copyLink(intern.id)}
                    className="btn-secondary text-xs px-2 py-1 whitespace-nowrap"
                  >
                    {linkCopiedId === intern.id ? t('Скопировано!') : t('Ссылка')}
                  </button>
                </td>
                {admin && (
                  <td className="py-1.5 pr-3">
                    {deletingId === intern.id ? (
                      <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                        <span className="text-danger-500 font-semibold">{t('Удалить анкету?')}</span>
                        <button
                          onClick={() => deleteIntern(intern.id)}
                          className="px-2 py-1 rounded-lg bg-danger-500 hover:bg-danger-600 text-white font-semibold"
                        >
                          {t('Да')}
                        </button>
                        <button onClick={() => setDeletingId(null)} className="btn-secondary text-xs px-2 py-1">
                          {t('Отмена')}
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeletingId(intern.id)}
                        className="text-danger-500 hover:text-danger-600 text-xs whitespace-nowrap"
                      >
                        {t('Удалить')}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length + 2 + (admin ? 1 : 0)}
                  className="py-6 text-center text-navy-400 dark:text-navy-500"
                >
                  {t('Анкет не найдено')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {group && !group.isOpen && (
        <GroupProgress group={group} interns={filtered} totalCount={groupInterns.length} update={update} />
      )}
      {group && group.isOpen && (
        <p className="text-sm text-navy-400 dark:text-navy-500">
          {t('Посещаемость и домашние задания станут доступны здесь после закрытия группы.')}
        </p>
      )}
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="text-xl font-bold">{value}</div>
      <div className="text-xs text-navy-500 dark:text-navy-400">{label}</div>
    </div>
  )
}

function GroupSummary({ group, interns }) {
  const { t } = useI18n()
  const stats = useMemo(() => computeGroupStats(group, interns), [group, interns])

  return (
    <div className="card">
      <h2 className="font-semibold mb-4">{t('Сводка по группе')}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat
          label={t('Стажёров')}
          value={
            stats.withdrawnCount > 0 ? (
              <>
                {stats.internCount}
                <span className="text-sm font-normal text-navy-400 dark:text-navy-500">
                  {' '}
                  {t('(+{n} отказались)', { n: stats.withdrawnCount })}
                </span>
              </>
            ) : (
              interns.length
            )
          }
        />
        <Stat label={t('Посещаемость')} value={stats.attendancePct === null ? '—' : `${stats.attendancePct}%`} />
        <Stat label={t('ДЗ выполнено')} value={stats.homeworkPct === null ? '—' : `${stats.homeworkPct}%`} />
        <Stat
          label={t('Экзамен')}
          value={
            <span className="text-sm font-normal space-x-2">
              <span className="text-success-600 dark:text-success-400 font-semibold">{t('{n} сдали', { n: stats.exam.passed })}</span>
              <span className="text-warning-600 dark:text-warning-500 font-semibold">{t('{n} пересдача', { n: stats.exam.retake })}</span>
              <span className="text-danger-500 font-semibold">{t('{n} не сдали', { n: stats.exam.failed })}</span>
              <span className="text-navy-400 dark:text-navy-500 font-semibold">{t('{n} не начат', { n: stats.exam.notStarted })}</span>
            </span>
          }
        />
      </div>
    </div>
  )
}

function GroupProgress({ group, interns, totalCount, update }) {
  const { t } = useI18n()
  const [newLessonName, setNewLessonName] = useState('')
  const [newLessonDate, setNewLessonDate] = useState('')
  const [removingLessonId, setRemovingLessonId] = useState(null)
  const [withdrawing, setWithdrawing] = useState({ id: null, reason: '' })
  const [restoringId, setRestoringId] = useState(null)
  const noHomeworkId = firstLessonId(group.lessons)

  function patchGroup(patch) {
    update((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === group.id ? { ...g, ...patch } : g)),
    }))
  }

  function addLesson() {
    if (!newLessonName.trim()) return
    const lesson = { id: uid(), name: newLessonName.trim(), date: newLessonDate }
    patchGroup({ lessons: [...group.lessons, lesson] })
    setNewLessonName('')
    setNewLessonDate('')
  }

  function removeLesson(id) {
    update(
      (prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === group.id ? { ...g, lessons: g.lessons.filter((l) => l.id !== id) } : g,
        ),
      }),
      { label: `Удалено занятие «${group.lessons.find((l) => l.id === id)?.name || '—'}» в группе «${group.name}»` },
    )
    setRemovingLessonId(null)
  }

  function toggleAttendance(internId, lessonId) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, attendance: { ...i.attendance, [lessonId]: !i.attendance[lessonId] } } : i,
      ),
    }))
  }

  function setHomework(internId, lessonId, value) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, homework: { ...i.homework, [lessonId]: value } } : i,
      ),
    }))
  }

  function setComment(internId, lessonId, value) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, comments: { ...i.comments, [lessonId]: value } } : i,
      ),
    }))
  }

  function withdrawIntern(internId) {
    const reason = withdrawing.reason.trim()
    setWithdrawing({ id: null, reason: '' })
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId
          ? { ...i, withdrawn: true, withdrawnAt: new Date().toISOString(), withdrawnReason: reason }
          : i,
      ),
    }))
  }

  function restoreIntern(internId) {
    setRestoringId(null)
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, withdrawn: false, withdrawnAt: '', withdrawnReason: '' } : i,
      ),
    }))
  }

  return (
    <div className="card space-y-4">
      <h2 className="font-semibold">{t('Прогресс — {name}', { name: group.name })}</h2>

      <div className="flex flex-wrap gap-2 items-end">
        <div>
          <label className="field-label">{t('Название занятия')}</label>
          <input
            className="field-input"
            value={newLessonName}
            onChange={(e) => setNewLessonName(e.target.value)}
            placeholder={t('Например, Занятие 1')}
          />
        </div>
        <div>
          <label className="field-label">{t('Дата')}</label>
          <input
            type="date"
            className="field-input"
            value={newLessonDate}
            onChange={(e) => setNewLessonDate(e.target.value)}
          />
        </div>
        <button onClick={addLesson} className="btn-primary">
          {t('Добавить занятие')}
        </button>
      </div>

      {interns.length === 0 ? (
        <p className="text-navy-400 dark:text-navy-500">
          {totalCount > 0 ? t('Совпадений не найдено.') : t('В группе нет стажёров.')}
        </p>
      ) : group.lessons.length === 0 ? (
        <p className="text-navy-400 dark:text-navy-500">{t('Добавьте занятие, чтобы отмечать посещаемость.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="text-sm border-separate border-spacing-0">
            <thead>
              <tr className="text-left text-navy-500 dark:text-navy-400">
                <th className="sticky left-0 z-10 bg-white dark:bg-navy-900 py-2 pr-3 whitespace-nowrap border-b border-navy-100 dark:border-navy-700">
                  {t('ФИО')}
                </th>
                {group.lessons.map((l) => (
                  <th
                    key={l.id}
                    className="py-2 px-2 min-w-[190px] border-b border-navy-100 dark:border-navy-700 align-bottom"
                  >
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span>
                        {l.name}
                        {l.date ? ` · ${formatDate(l.date)}` : ''}
                      </span>
                      <span
                        onClick={() => setRemovingLessonId(l.id)}
                        className="opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                        title={t('Удалить занятие')}
                      >
                        ✕
                      </span>
                    </div>
                    {removingLessonId === l.id && (
                      <div className="mt-2 space-y-1.5 font-normal text-xs">
                        <p className="text-danger-500 font-semibold whitespace-normal">
                          {t('Удалить занятие? Отметки посещаемости и ДЗ по нему будут потеряны.')}
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => removeLesson(l.id)}
                            className="px-2 py-1 rounded-lg bg-danger-500 hover:bg-danger-600 text-white font-semibold"
                          >
                            {t('Да, удалить')}
                          </button>
                          <button
                            onClick={() => setRemovingLessonId(null)}
                            className="btn-secondary text-xs px-2 py-1"
                          >
                            {t('Отмена')}
                          </button>
                        </div>
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {interns.map((i) => (
                <tr
                  key={i.id}
                  className={
                    'border-b border-navy-50 dark:border-navy-800 last:border-0 ' +
                    (i.withdrawn ? 'opacity-50' : '')
                  }
                >
                  <td className="sticky left-0 z-10 bg-white dark:bg-navy-900 py-2 pr-3 whitespace-nowrap font-medium align-top">
                    <div className="flex items-start gap-2">
                      <Avatar name={`${i.firstName} ${i.lastName}`} size={28} />
                      <div>
                        <span className={i.withdrawn ? 'line-through text-navy-400 dark:text-navy-500' : ''}>
                          {i.lastName} {i.firstName}
                        </span>
                        {i.addedByTrainer && (
                          <div className="mt-1">
                            <span
                              className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                              title={t('Добавлен тренером, не через анкету')}
                            >
                              {t('Добавлен тренером')}
                              {i.joinedAt ? ` · ${formatDate(i.joinedAt)}` : ''}
                            </span>
                          </div>
                        )}
                        {i.withdrawn ? (
                          <div className="mt-1 space-y-0.5">
                            <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-danger-50 text-danger-500 dark:bg-danger-500/10 dark:text-danger-400">
                              {t('Отказался')}
                              {i.withdrawnAt ? ` · ${formatDate(i.withdrawnAt)}` : ''}
                            </span>
                            {i.withdrawnReason && (
                              <p className="text-[11px] text-navy-400 dark:text-navy-500 max-w-[160px] whitespace-normal">
                                {i.withdrawnReason}
                              </p>
                            )}
                            {restoringId === i.id ? (
                              <div className="space-y-1 text-[11px] font-normal">
                                <p className="whitespace-normal max-w-[180px]">{t('Вернуть стажёра в активное обучение?')}</p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => restoreIntern(i.id)}
                                    className="btn-primary text-[11px] px-2 py-1"
                                  >
                                    {t('Да, вернуть')}
                                  </button>
                                  <button
                                    onClick={() => setRestoringId(null)}
                                    className="btn-secondary text-[11px] px-2 py-1"
                                  >
                                    {t('Отмена')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => setRestoringId(i.id)}
                                className="block text-[11px] text-navy-400 hover:text-success-600 dark:hover:text-success-400 underline"
                              >
                                {t('Восстановить')}
                              </button>
                            )}
                          </div>
                        ) : withdrawing.id === i.id ? (
                          <div className="mt-1 space-y-1.5 text-[11px] font-normal max-w-[220px]">
                            <p className="whitespace-normal">
                              {t('Отметить как отказавшегося? Стажёр будет исключён из статистики группы, но останется в списке.')}
                            </p>
                            <input
                              className="field-input text-xs py-1"
                              placeholder={t('Причина (необязательно)')}
                              value={withdrawing.reason}
                              onChange={(e) => setWithdrawing((w) => ({ ...w, reason: e.target.value }))}
                              autoFocus
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => withdrawIntern(i.id)}
                                className="px-2 py-1 rounded-lg bg-danger-500 hover:bg-danger-600 text-white font-semibold"
                              >
                                {t('Подтвердить')}
                              </button>
                              <button
                                onClick={() => setWithdrawing({ id: null, reason: '' })}
                                className="btn-secondary text-[11px] px-2 py-1"
                              >
                                {t('Отмена')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setWithdrawing({ id: i.id, reason: '' })}
                            className="block mt-1 text-[11px] text-navy-400 hover:text-danger-500 dark:hover:text-danger-400 underline font-normal"
                          >
                            {t('Отказался от обучения')}
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                  {group.lessons.map((l) => {
                    const beforeJoin = i.joinedAt && l.date && l.date < i.joinedAt
                    return (
                      <td key={l.id} className="py-2 px-2 align-top">
                        {beforeJoin ? (
                          <div
                            className="text-xs text-navy-400 dark:text-navy-500 italic py-1"
                            title={t('Стажёр добавлен позже этого занятия — не учитывается в статистике')}
                          >
                            {t('До добавления')}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <button
                              onClick={() => toggleAttendance(i.id, l.id)}
                              className={
                                'w-full px-2 py-1 rounded-full text-xs font-semibold ' +
                                (i.attendance[l.id]
                                  ? 'bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-400'
                                  : 'bg-danger-50 text-danger-500 dark:bg-danger-500/10 dark:text-danger-400')
                              }
                            >
                              {i.attendance[l.id] ? t('Присутствовал') : t('Отсутствовал')}
                            </button>
                            {l.id === noHomeworkId ? (
                              <div className="text-xs text-navy-400 dark:text-navy-500 italic py-1.5 text-center">
                                {t('Первый день — без ДЗ')}
                              </div>
                            ) : (
                              <select
                                className="field-input text-xs py-1"
                                value={i.homework[l.id] || ''}
                                onChange={(e) => setHomework(i.id, l.id, e.target.value)}
                              >
                                <option value="">{t('ДЗ: не указано')}</option>
                                {HOMEWORK_STATUSES.map((h) => (
                                  <option key={h.value} value={h.value}>
                                    {t(h.label)}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              className="field-input text-xs py-1"
                              placeholder={t('Комментарий')}
                              value={i.comments?.[l.id] || ''}
                              onChange={(e) => setComment(i.id, l.id, e.target.value)}
                            />
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
