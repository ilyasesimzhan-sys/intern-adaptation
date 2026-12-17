import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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
import InternProfileDrawer from '../../components/InternProfileDrawer.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { EmptyNote } from '../../components/ui/Page.jsx'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'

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

const REQUIRED = msg('Заполнение обязательно')
const PHONE_ERROR = msg('Введите номер полностью, пример: +77077777777')

// Телефон в любом виде (8 707..., 7707..., +7 (707) ...) → +77071234567; null, если номер неполный.
function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '')
  if (d.length === 10) return '+7' + d
  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) return '+7' + d.slice(1)
  return null
}

function TransferBadge({ intern }) {
  const { t } = useI18n()
  if (!intern.transferredAt) return null
  return (
    <span
      className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400"
      title={
        t('Переведён(а) {date}', { date: formatDate(intern.transferredAt) }) +
        (intern.transferredBy ? ` · ${intern.transferredBy}` : '')
      }
    >
      ↪ {t('из «{group}»', { group: intern.transferredFromGroupName || '—' })}
    </span>
  )
}

function ManualError({ text }) {
  const { t } = useI18n()
  if (!text) return null
  return (
    <p data-field-error className="text-danger-500 text-xs mt-1">
      {t(text)}
    </p>
  )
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
    () => activeVisibleGroups(groups, currentTrainer).sort(compareGroupsFresh),
    [groups, currentTrainer],
  )
  // ?group=… — переход сюда из «Что сделать сегодня» сразу открывает нужную группу.
  const [params] = useSearchParams()
  const [groupId, setGroupId] = useState(() => {
    const wanted = params.get('group')
    return sortedGroups.some((g) => g.id === wanted) ? wanted : sortedGroups[0]?.id || ''
  })
  const [view, setView] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState(false)
  const [linkCopiedId, setLinkCopiedId] = useState(null)
  const [addingManually, setAddingManually] = useState(false)
  const [manualForm, setManualForm] = useState(EMPTY_MANUAL_FORM)
  const [manualErrors, setManualErrors] = useState({})
  const [deletingId, setDeletingId] = useState(null)
  const [transfer, setTransfer] = useState({ id: null, targetId: '' })
  const [transferDone, setTransferDone] = useState(null)
  // Перевести можно в любую активную группу любого тренера (например, в параллельную группу коллеги).
  const transferTargets = groups.filter((g) => !g.archived && g.id !== groupId).sort(compareGroupsFresh)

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

  // Перевод стажёра между группами (в т.ч. к другому тренеру). Занятия у групп свои, поэтому в новой группе
  // посещаемость и ДЗ считаются с сегодняшнего дня (joinedAt) — прошедшие занятия на статистику не влияют.
  function transferIntern(intern, targetId) {
    const target = groups.find((g) => g.id === targetId)
    if (!target) return
    const from = groups.find((g) => g.id === intern.groupId)
    const now = new Date().toISOString()
    update(
      (prev) => ({
        ...prev,
        interns: prev.interns.map((i) =>
          i.id === intern.id
            ? {
                ...i,
                groupId: target.id,
                joinedAt: now.slice(0, 10),
                transferredAt: now,
                transferredFromGroupId: from?.id || '',
                transferredFromGroupName: from?.name || '',
                transferredBy: currentTrainer?.name || '',
              }
            : i,
        ),
      }),
      {
        label: `Стажёр ${intern.lastName} ${intern.firstName} переведён из группы «${from?.name || '—'}» в группу «${target.name}»`,
      },
    )
    setTransfer({ id: null, targetId: '' })
    setExpandedId(null)
    const owner = trainers.find((tr) => tr.id === target.ownerId)
    setTransferDone({ name: `${intern.lastName} ${intern.firstName}`, group: target.name, trainer: owner?.name || '' })
    setTimeout(() => setTransferDone(null), 6000)
  }

  function deleteIntern(id) {
    const intern = interns.find((i) => i.id === id)
    update((prev) => ({ ...prev, interns: prev.interns.filter((i) => i.id !== id) }), {
      label: `Удалена анкета стажёра ${intern ? `${intern.lastName} ${intern.firstName}` : ''}`.trim(),
    })
    setDeletingId(null)
  }

  function setManualField(field, value) {
    setManualForm((f) => ({ ...f, [field]: value }))
    setManualErrors((errs) => {
      if (!errs[field]) return errs
      const { [field]: _, ...rest } = errs
      return rest
    })
  }

  function cancelManual() {
    setAddingManually(false)
    setManualForm(EMPTY_MANUAL_FORM)
    setManualErrors({})
  }

  // Все поля обязательны — как в анкете руководителя. Подсветка появляется только после попытки добавить.
  function validateManual(form) {
    const errs = {}
    for (const key of Object.keys(EMPTY_MANUAL_FORM)) {
      if (key === 'cityOther') continue
      if (!String(form[key] || '').trim()) errs[key] = REQUIRED
    }
    if (form.city === 'Другой' && !form.cityOther.trim()) errs.cityOther = REQUIRED
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = msg('Некорректный email')
    if (form.phone.trim() && !normalizePhone(form.phone)) errs.phone = PHONE_ERROR
    if (form.managerContact.trim() && !normalizePhone(form.managerContact)) errs.managerContact = PHONE_ERROR
    return errs
  }

  function addInternManually(e) {
    e.preventDefault()
    const errs = validateManual(manualForm)
    setManualErrors(errs)
    if (Object.keys(errs).length > 0) return
    const { cityOther, ...rest } = manualForm
    const now = new Date().toISOString()
    update((prev) => ({
      ...prev,
      interns: [
        ...prev.interns,
        {
          id: uid(),
          ...withProperNames(rest),
          email: manualForm.email.trim(),
          phone: normalizePhone(manualForm.phone),
          managerContact: normalizePhone(manualForm.managerContact),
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
    cancelManual()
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

  const owner = group ? trainers.find((tr) => tr.id === group.ownerId) : null
  // Пока сбор открыт, занятий ещё нет — по умолчанию показываем анкеты; после закрытия — журнал занятий.
  const currentView = view || (group && !group.isOpen ? 'lessons' : 'profiles')

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t('Список стажёров')}</h1>
        <select
          className="field-input max-w-md"
          value={groupId}
          onChange={(e) => {
            setGroupId(e.target.value)
            setView(null)
            setExpandedId(null)
          }}
        >
          {sortedGroups.map((g) => {
            const o = trainers.find((tr) => tr.id === g.ownerId)
            return (
              <option key={g.id} value={g.id}>
                {g.name} — {o ? o.name : t('без тренера')} {g.isOpen ? t('(открыта)') : t('(закрыта)')}
              </option>
            )
          })}
        </select>
      </div>

      {group && <GroupSummary group={group} interns={groupInterns} owner={owner} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-navy-100/70 dark:bg-navy-800 gap-1">
          <ViewTab
            active={currentView === 'lessons'}
            onClick={() => setView('lessons')}
            icon="📅"
            label={t('Занятия и посещаемость')}
            count={group?.lessons?.length || 0}
          />
          <ViewTab
            active={currentView === 'profiles'}
            onClick={() => setView('profiles')}
            icon="🪪"
            label={t('Анкеты')}
            count={groupInterns.length}
          />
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

      {currentView === 'profiles' && addingManually && (
        <form
          onSubmit={addInternManually}
          noValidate
          className="card space-y-3 border-sky-200 dark:border-sky-500/30 animate-fadein"
        >
          <h2 className="font-semibold">{t('Добавить стажёра вручную')}</h2>
          <p className="text-xs text-navy-400 dark:text-navy-500">
            {t('Все поля обязательны.')}{' '}
            {t('Будет отмечен как добавленный тренером. Посещаемость и ДЗ будут учитываться в сводке группы только начиная с сегодняшней даты — прошедшие занятия на его статистику не повлияют.')}
          </p>
          {Object.keys(manualErrors).length > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-danger-500/40 bg-danger-50 dark:bg-danger-500/10 p-3 text-sm animate-fadein">
              <span className="text-xl leading-none">⚠️</span>
              <div>
                <div className="font-semibold text-danger-600 dark:text-danger-400">
                  {t('Так нельзя — стажёр не может быть принят.')}
                </div>
                <div className="text-danger-600/90 dark:text-danger-400/90">
                  {t('Заполните все поля анкеты. Незаполненных или неверных полей: {n}.', {
                    n: Object.keys(manualErrors).length,
                  })}
                </div>
              </div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="field-label">{t('Фамилия')} *</label>
              <input className="field-input" value={manualForm.lastName} onChange={(e) => setManualField('lastName', e.target.value)} />
              <ManualError text={manualErrors.lastName} />
            </div>
            <div>
              <label className="field-label">{t('Имя')} *</label>
              <input className="field-input" value={manualForm.firstName} onChange={(e) => setManualField('firstName', e.target.value)} />
              <ManualError text={manualErrors.firstName} />
            </div>
            <div>
              <label className="field-label">{t('Email')} *</label>
              <input type="email" className="field-input" value={manualForm.email} onChange={(e) => setManualField('email', e.target.value)} />
              <ManualError text={manualErrors.email} />
            </div>
            <div>
              <label className="field-label">{t('Регион')} *</label>
              <select className="field-input" value={manualForm.region} onChange={(e) => setManualField('region', e.target.value)}>
                <option value="">{t('Выберите регион')}</option>
                {REGIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {t(r.label)}
                  </option>
                ))}
              </select>
              <ManualError text={manualErrors.region} />
            </div>
            <div>
              <label className="field-label">{t('Подразделение')} *</label>
              <select className="field-input" value={manualForm.department} onChange={(e) => setManualField('department', e.target.value)}>
                <option value="">{t('Выберите подразделение')}</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <ManualError text={manualErrors.department} />
            </div>
            <div>
              <label className="field-label">{t('Должность')} *</label>
              <input className="field-input" value={manualForm.position} onChange={(e) => setManualField('position', e.target.value)} />
              <ManualError text={manualErrors.position} />
            </div>
            <div>
              <label className="field-label">{t('Телефон')} *</label>
              <input
                className="field-input"
                placeholder="+77077777777"
                value={manualForm.phone}
                onChange={(e) => setManualField('phone', e.target.value)}
              />
              <ManualError text={manualErrors.phone} />
            </div>
            <div>
              <label className="field-label">{t('ФИО руководителя')} *</label>
              <input className="field-input" value={manualForm.managerName} onChange={(e) => setManualField('managerName', e.target.value)} />
              <ManualError text={manualErrors.managerName} />
            </div>
            <div>
              <label className="field-label">{t('Контакты руководителя')} *</label>
              <input
                className="field-input"
                placeholder="+77077777777"
                value={manualForm.managerContact}
                onChange={(e) => setManualField('managerContact', e.target.value)}
              />
              <ManualError text={manualErrors.managerContact} />
            </div>
            <div>
              <label className="field-label">{t('Город/район')} *</label>
              <SearchSelect
                value={manualForm.city}
                onChange={(city) => setManualField('city', city)}
                options={KZ_CITIES}
                optionLabel={(city) => (city === 'Другой' ? t('Другой') : city)}
                placeholder={t('Выберите или начните вводить город/район')}
              />
              <ManualError text={manualErrors.city} />
            </div>
            {manualForm.city === 'Другой' && (
              <div>
                <label className="field-label">{t('Укажите город или село')} *</label>
                <input className="field-input" value={manualForm.cityOther} onChange={(e) => setManualField('cityOther', e.target.value)} />
                <ManualError text={manualErrors.cityOther} />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              {t('Добавить')}
            </button>
            <button type="button" onClick={cancelManual} className="btn-secondary">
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

      {currentView === 'profiles' && (
        <div className="space-y-3 animate-fadein">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-navy-500 dark:text-navy-400">
              {t('Нажмите на стажёра, чтобы открыть и изменить анкету.')}
            </p>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => (addingManually ? cancelManual() : setAddingManually(true))} className="btn-primary">
                {addingManually ? t('Отмена') : t('+ Добавить стажёра')}
              </button>
              <button onClick={copyTable} className="btn-secondary">
                {copied === 'success' ? t('Скопировано!') : copied === 'error' ? t('Не удалось скопировать') : t('Копировать таблицу')}
              </button>
            </div>
          </div>

          {transferDone && (
            <div className="flex items-center gap-3 rounded-xl border border-success-500/40 bg-success-50 dark:bg-success-500/10 p-3 text-sm animate-fadein">
              <span className="text-xl">✅</span>
              <span className="text-success-700 dark:text-success-400">
                {t('{name} переведён(а) в группу «{group}»', { name: transferDone.name, group: transferDone.group })}
                {transferDone.trainer ? ` · ${t('тренер')}: ${transferDone.trainer}` : ''}
              </span>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyNote icon="📝">{t('Анкет не найдено')}</EmptyNote>
          ) : (
            <div className="space-y-2">
              {filtered.map((intern, idx) => {
                const open = expandedId === intern.id
                return (
                  <div
                    key={intern.id}
                    className={
                      'rounded-2xl border bg-white dark:bg-navy-900 transition-shadow ' +
                      (open
                        ? 'border-sky-300 dark:border-sky-500/40 shadow-md'
                        : 'border-navy-100 dark:border-navy-800 hover:shadow-md hover:border-navy-200 dark:hover:border-navy-700')
                    }
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedId(open ? null : intern.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setExpandedId(open ? null : intern.id)
                        }
                      }}
                      className="flex flex-wrap items-center gap-3 px-4 py-3 cursor-pointer select-none"
                    >
                      <span className="w-6 text-xs font-semibold text-navy-300 dark:text-navy-600 text-right">{idx + 1}</span>
                      <Avatar name={`${intern.firstName} ${intern.lastName}`} size={36} />
                      <div className="min-w-0 flex-1">
                        <div
                          className={
                            'font-semibold truncate ' +
                            (intern.withdrawn ? 'line-through text-navy-400 dark:text-navy-500' : '')
                          }
                        >
                          {intern.lastName} {intern.firstName}
                        </div>
                        <div className="text-xs text-navy-500 dark:text-navy-400 truncate">
                          {[intern.position, intern.city].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RegionBadge region={intern.region} />
                        {intern.department && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                            {intern.department}
                          </span>
                        )}
                        {intern.addedByTrainer && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                            title={t('Добавлен тренером') + (intern.joinedAt ? ' · ' + formatDate(intern.joinedAt) : '')}
                          >
                            {t('Добавлен тренером')}
                          </span>
                        )}
                        <TransferBadge intern={intern} />
                        {intern.withdrawn && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-danger-50 text-danger-500 dark:bg-danger-500/10 dark:text-danger-400">
                            {t('Отказался')}
                          </span>
                        )}
                      </div>
                      <span className="hidden md:block text-sm text-navy-600 dark:text-navy-300 whitespace-nowrap w-36 text-right">
                        {intern.phone || '—'}
                      </span>
                      <span
                        className={
                          'text-navy-400 transition-transform duration-200 ' + (open ? 'rotate-180 text-sky-500' : '')
                        }
                      >
                        ▾
                      </span>
                    </div>

                    {open && (
                      <div className="px-4 pb-4 pt-3 border-t border-navy-100 dark:border-navy-800 space-y-3 animate-fadein">
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {COLUMNS.map((c) => (
                            <div key={c.key}>
                              <label className="field-label text-xs">{t(c.label)}</label>
                              {c.options ? (
                                <select
                                  className="field-input"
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
                                  className="field-input"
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
                            </div>
                          ))}
                        </div>
                        {transfer.id === intern.id && (
                          <div className="rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/10 p-3 space-y-2 text-sm animate-fadein">
                            <div className="font-semibold text-violet-700 dark:text-violet-300">
                              ↪ {t('Перевести {name} в другую группу', { name: `${intern.lastName} ${intern.firstName}` })}
                            </div>
                            {transferTargets.length === 0 ? (
                              <p className="text-navy-500 dark:text-navy-400">{t('Других активных групп сейчас нет.')}</p>
                            ) : (
                              <>
                                <select
                                  className="field-input max-w-xl"
                                  value={transfer.targetId}
                                  onChange={(e) => setTransfer((tr) => ({ ...tr, targetId: e.target.value }))}
                                >
                                  <option value="">{t('Выберите группу')}</option>
                                  {transferTargets.map((g) => {
                                    const o = trainers.find((tr) => tr.id === g.ownerId)
                                    const n = interns.filter((x) => x.groupId === g.id && !x.withdrawn).length
                                    return (
                                      <option key={g.id} value={g.id}>
                                        {g.name} — {o ? o.name : t('без тренера')} · {t('стажёров: {n}', { n })}
                                      </option>
                                    )
                                  })}
                                </select>
                                <p className="text-xs text-navy-500 dark:text-navy-400">
                                  {t('Стажёр исчезнет из этой группы и появится у тренера выбранной группы. Анкета и экзамен сохранятся. Посещаемость и ДЗ в новой группе учитываются с сегодняшнего дня.')}
                                </p>
                              </>
                            )}
                            <div className="flex gap-2">
                              <button
                                onClick={() => transferIntern(intern, transfer.targetId)}
                                disabled={!transfer.targetId}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-500 hover:bg-violet-600 text-white disabled:opacity-40"
                              >
                                {t('Перевести')}
                              </button>
                              <button onClick={() => setTransfer({ id: null, targetId: '' })} className="btn-secondary text-xs px-3 py-1.5">
                                {t('Отмена')}
                              </button>
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-2">
                            <button onClick={() => copyLink(intern.id)} className="btn-secondary text-xs px-3 py-1.5">
                              🔗 {linkCopiedId === intern.id ? t('Скопировано!') : t('Ссылка на прогресс')}
                            </button>
                            {transfer.id !== intern.id && (
                              <button
                                onClick={() => setTransfer({ id: intern.id, targetId: '' })}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300 dark:hover:bg-violet-500/20"
                              >
                                ↪ {t('Перевести в другую группу')}
                              </button>
                            )}
                          </div>
                          {admin &&
                            (deletingId === intern.id ? (
                              <div className="flex items-center gap-2 text-xs">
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
                                className="text-danger-500 hover:text-danger-600 text-xs"
                              >
                                🗑 {t('Удалить')}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {currentView === 'lessons' && group && !group.isOpen && (
        <GroupProgress group={group} interns={filtered} totalCount={groupInterns.length} update={update} />
      )}
      {currentView === 'lessons' && group && group.isOpen && (
        <div className="card text-center space-y-2">
          <div className="text-4xl">⏳</div>
          <p className="text-navy-500 dark:text-navy-400">
            {t('Посещаемость и домашние задания станут доступны здесь после закрытия группы.')}
          </p>
        </div>
      )}
    </div>
  )
}

const REGION_COLORS = {
  АРДТ: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
  ЦРДТ: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
  ВРДТ: 'bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500',
  СРДТ: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200',
  ЮРДТ: 'bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500',
  ЗРДТ: 'bg-danger-50 text-danger-600 dark:bg-danger-500/15 dark:text-danger-500',
}

function RegionBadge({ region }) {
  if (!region) return null
  return (
    <span className={'px-2 py-0.5 rounded-full text-[11px] font-bold ' + (REGION_COLORS[region] || REGION_COLORS.СРДТ)}>
      {region}
    </span>
  )
}

function ViewTab({ active, onClick, icon, label, count }) {
  return (
    <button
      onClick={onClick}
      className={
        'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ' +
        (active
          ? 'bg-white text-navy-800 shadow-sm dark:bg-navy-950 dark:text-white'
          : 'text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200')
      }
    >
      <span>{icon}</span>
      <span>{label}</span>
      <span
        className={
          'min-w-[22px] px-1.5 py-0.5 rounded-full text-[11px] ' +
          (active ? 'bg-sky-500 text-white' : 'bg-navy-200/70 text-navy-600 dark:bg-navy-700 dark:text-navy-300')
        }
      >
        {count}
      </span>
    </button>
  )
}

function StatTile({ icon, label, value, accent }) {
  return (
    <div className="rounded-xl bg-white/10 backdrop-blur-sm p-3 border border-white/10">
      <div className="flex items-center gap-2 text-xs text-white/75">
        <span className={'w-6 h-6 rounded-lg grid place-items-center text-sm ' + accent}>{icon}</span>
        {label}
      </div>
      <div className="mt-1.5 text-2xl font-bold font-display">{value}</div>
    </div>
  )
}

function GroupSummary({ group, interns, owner }) {
  const { t } = useI18n()
  const stats = useMemo(() => computeGroupStats(group, interns), [group, interns])

  return (
    <div className="relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white bg-gradient-to-br from-navy-800 via-navy-600 to-sky-500 shadow-lg">
      <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-white/10" />
      <div className="absolute right-24 -bottom-20 w-40 h-40 rounded-full bg-sky-300/20" />
      <div className="relative space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg sm:text-xl font-bold font-display">{group.name}</h2>
          <span
            className={
              'px-2.5 py-0.5 rounded-full text-xs font-semibold ' +
              (group.isOpen ? 'bg-success-500 text-white' : 'bg-white/20 text-white')
            }
          >
            {group.isOpen ? t('Сбор открыт') : t('Идёт обучение')}
          </span>
          {owner && <span className="text-sm text-white/75">· {owner.name}</span>}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile
            icon="👥"
            accent="bg-sky-400/30"
            label={t('Стажёров')}
            value={
              <>
                {stats.internCount}
                {stats.withdrawnCount > 0 && (
                  <span className="text-xs font-normal text-white/70">
                    {' '}
                    {t('(+{n} отказались)', { n: stats.withdrawnCount })}
                  </span>
                )}
              </>
            }
          />
          <StatTile
            icon="✅"
            accent="bg-success-500/40"
            label={t('Посещаемость')}
            value={stats.attendancePct === null ? '—' : `${stats.attendancePct}%`}
          />
          <StatTile
            icon="📝"
            accent="bg-violet-400/40"
            label={t('ДЗ выполнено')}
            value={stats.homeworkPct === null ? '—' : `${stats.homeworkPct}%`}
          />
          <StatTile
            icon="🎓"
            accent="bg-warning-500/40"
            label={t('Экзамен')}
            value={
              <div className="flex flex-wrap gap-1 text-[11px] font-semibold font-sans pt-1">
                <span className="px-1.5 py-0.5 rounded-md bg-success-500/80">{t('{n} сдали', { n: stats.exam.passed })}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-warning-500/80">{t('{n} пересдача', { n: stats.exam.retake })}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-danger-500/80">{t('{n} не сдали', { n: stats.exam.failed })}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-white/20">{t('{n} не начат', { n: stats.exam.notStarted })}</span>
              </div>
            }
          />
        </div>
      </div>
    </div>
  )
}

const HW_STYLES = {
  done: { icon: '✓', on: 'bg-success-500 text-white border-success-500', off: 'hover:bg-success-50 hover:text-success-600 dark:hover:bg-success-500/10' },
  partial: { icon: '½', on: 'bg-warning-500 text-white border-warning-500', off: 'hover:bg-warning-50 hover:text-warning-600 dark:hover:bg-warning-500/10' },
  not_done: { icon: '✗', on: 'bg-danger-500 text-white border-danger-500', off: 'hover:bg-danger-50 hover:text-danger-500 dark:hover:bg-danger-500/10' },
}

// Занятие, которое открывается по умолчанию: сегодняшнее, иначе последнее прошедшее, иначе самое последнее.
function defaultLessonId(lessons) {
  if (!lessons.length) return null
  const today = new Date().toISOString().slice(0, 10)
  const dated = lessons.filter((l) => l.date)
  const todays = dated.find((l) => l.date === today)
  if (todays) return todays.id
  const past = dated.filter((l) => l.date < today).sort((a, b) => b.date.localeCompare(a.date))
  if (past.length) return past[0].id
  return lessons[lessons.length - 1].id
}

function GroupProgress({ group, interns, totalCount, update }) {
  const { t } = useI18n()
  const [newLessonName, setNewLessonName] = useState('')
  const [newLessonDate, setNewLessonDate] = useState('')
  const [addingLesson, setAddingLesson] = useState(false)
  const [pickedLessonId, setPickedLessonId] = useState(null)
  const [removingLessonId, setRemovingLessonId] = useState(null)
  const [withdrawing, setWithdrawing] = useState({ id: null, reason: '' })
  const [restoringId, setRestoringId] = useState(null)
  const [profileId, setProfileId] = useState(null)
  const closeProfile = useCallback(() => setProfileId(null), [])
  const noHomeworkId = firstLessonId(group.lessons)
  const lessons = group.lessons

  const lesson = lessons.find((l) => l.id === pickedLessonId) || lessons.find((l) => l.id === defaultLessonId(lessons)) || null
  const lessonIndex = lesson ? lessons.indexOf(lesson) : -1

  // Кто учитывается на этом занятии: не отказавшиеся и добавленные не позже даты занятия.
  const countsFor = (i, l) => !i.withdrawn && !(i.joinedAt && l.date && l.date < i.joinedAt)

  function patchGroup(patch) {
    update((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === group.id ? { ...g, ...patch } : g)),
    }))
  }

  function addLesson(e) {
    e?.preventDefault()
    if (!newLessonName.trim()) return
    const l = { id: uid(), name: newLessonName.trim(), date: newLessonDate }
    patchGroup({ lessons: [...lessons, l] })
    setNewLessonName('')
    setNewLessonDate('')
    setAddingLesson(false)
    setPickedLessonId(l.id)
  }

  function openAddLesson() {
    setAddingLesson(true)
    setNewLessonName(t('Занятие {n}', { n: lessons.length + 1 }))
    setNewLessonDate(new Date().toISOString().slice(0, 10))
  }

  function removeLesson(id) {
    update(
      (prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === group.id ? { ...g, lessons: g.lessons.filter((l) => l.id !== id) } : g,
        ),
      }),
      { label: `Удалено занятие «${lessons.find((l) => l.id === id)?.name || '—'}» в группе «${group.name}»` },
    )
    setRemovingLessonId(null)
    setPickedLessonId(null)
  }

  function toggleAttendance(internId, lessonId) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) =>
        i.id === internId ? { ...i, attendance: { ...i.attendance, [lessonId]: !i.attendance?.[lessonId] } } : i,
      ),
    }))
  }

  function markAllPresent(l) {
    const ids = new Set(interns.filter((i) => countsFor(i, l)).map((i) => i.id))
    update(
      (prev) => ({
        ...prev,
        interns: prev.interns.map((i) =>
          ids.has(i.id) ? { ...i, attendance: { ...i.attendance, [l.id]: true } } : i,
        ),
      }),
      { label: `Отмечены все присутствующими: «${l.name}» в группе «${group.name}»` },
    )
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

  const counted = lesson ? interns.filter((i) => countsFor(i, lesson)) : []
  const presentCount = lesson ? counted.filter((i) => i.attendance?.[lesson.id]).length : 0
  const hwDoneCount = lesson ? counted.filter((i) => i.homework?.[lesson.id] === 'done').length : 0
  const hasHomework = lesson && lesson.id !== noHomeworkId

  return (
    <div className="space-y-4 animate-fadein">
      {/* Лента занятий: выбор дня сверху, без прокрутки вниз */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{t('Занятия группы')}</h2>
          {!addingLesson && (
            <button onClick={openAddLesson} className="btn-primary text-sm px-3 py-1.5">
              {t('+ День обучения')}
            </button>
          )}
        </div>

        {addingLesson && (
          <form
            onSubmit={addLesson}
            className="flex flex-wrap gap-2 items-end p-3 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20 animate-fadein"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="field-label text-xs">{t('Название занятия')}</label>
              <input
                className="field-input"
                value={newLessonName}
                onChange={(e) => setNewLessonName(e.target.value)}
                placeholder={t('Например, Занятие 1')}
                autoFocus
              />
            </div>
            <div>
              <label className="field-label text-xs">{t('Дата')}</label>
              <input
                type="date"
                className="field-input"
                value={newLessonDate}
                onChange={(e) => setNewLessonDate(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary">
              {t('Добавить занятие')}
            </button>
            <button type="button" onClick={() => setAddingLesson(false)} className="btn-secondary">
              {t('Отмена')}
            </button>
          </form>
        )}

        {lessons.length === 0 ? (
          <p className="text-sm text-navy-400 dark:text-navy-500">{t('Добавьте занятие, чтобы отмечать посещаемость.')}</p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {lessons.map((l, idx) => {
              const active = lesson?.id === l.id
              const c = interns.filter((i) => countsFor(i, l))
              const p = c.filter((i) => i.attendance?.[l.id]).length
              const pct = c.length ? Math.round((p / c.length) * 100) : 0
              const today = l.date === new Date().toISOString().slice(0, 10)
              return (
                <button
                  key={l.id}
                  onClick={() => {
                    setPickedLessonId(l.id)
                    setRemovingLessonId(null)
                  }}
                  className={
                    'shrink-0 w-36 text-left rounded-xl p-3 border-2 transition-all ' +
                    (active
                      ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10 shadow-md -translate-y-0.5'
                      : 'border-navy-100 dark:border-navy-700 hover:border-sky-300 dark:hover:border-sky-500/50 bg-white dark:bg-navy-900')
                  }
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={
                        'w-6 h-6 rounded-full grid place-items-center text-[11px] font-bold ' +
                        (active ? 'bg-sky-500 text-white' : 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200')
                      }
                    >
                      {idx + 1}
                    </span>
                    {today && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-warning-500 text-white">
                        {t('сегодня')}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-sm font-semibold truncate">{l.name}</div>
                  <div className="text-xs text-navy-400 dark:text-navy-500">{l.date ? formatDate(l.date) : t('без даты')}</div>
                  <div className="mt-2 h-1.5 rounded-full bg-navy-100 dark:bg-navy-700 overflow-hidden">
                    <div
                      className={'h-full rounded-full ' + (pct >= 80 ? 'bg-success-500' : pct >= 50 ? 'bg-warning-500' : 'bg-danger-500')}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-navy-500 dark:text-navy-400">
                    {t('{p} из {n} были', { p, n: c.length })}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {lesson && (
        <div className="card p-0 overflow-hidden">
          <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-sky-50 to-violet-50 dark:from-sky-500/10 dark:to-violet-500/10 border-b border-navy-100 dark:border-navy-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-sky-600 dark:text-sky-400">
                  {t('День {n}', { n: lessonIndex + 1 })}
                </div>
                <h3 className="text-lg font-bold font-display">
                  {lesson.name}
                  {lesson.date ? <span className="font-normal text-navy-500 dark:text-navy-400"> · {formatDate(lesson.date)}</span> : null}
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => markAllPresent(lesson)} className="btn-success text-xs px-3 py-1.5">
                  ✓ {t('Все присутствовали')}
                </button>
                {removingLessonId === lesson.id ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-danger-500 font-semibold max-w-[220px]">
                      {t('Удалить занятие? Отметки посещаемости и ДЗ по нему будут потеряны.')}
                    </span>
                    <button
                      onClick={() => removeLesson(lesson.id)}
                      className="px-2 py-1 rounded-lg bg-danger-500 hover:bg-danger-600 text-white font-semibold"
                    >
                      {t('Да, удалить')}
                    </button>
                    <button onClick={() => setRemovingLessonId(null)} className="btn-secondary text-xs px-2 py-1">
                      {t('Отмена')}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setRemovingLessonId(lesson.id)}
                    className="btn-secondary text-xs px-3 py-1.5 hover:!text-danger-500"
                  >
                    🗑 {t('Удалить занятие')}
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="px-2.5 py-1 rounded-full bg-success-500 text-white">
                {t('Присутствовали: {n}', { n: presentCount })}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-danger-500 text-white">
                {t('Отсутствовали: {n}', { n: counted.length - presentCount })}
              </span>
              {hasHomework ? (
                <span className="px-2.5 py-1 rounded-full bg-violet-500 text-white">
                  {t('ДЗ выполнено: {n} из {total}', { n: hwDoneCount, total: counted.length })}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-white/80 text-navy-500 dark:bg-navy-800 dark:text-navy-300">
                  {t('Первый день — без ДЗ')}
                </span>
              )}
            </div>
          </div>

          {interns.length === 0 ? (
            <div className="p-4">
              <EmptyNote icon={totalCount > 0 ? '🔍' : '🧑‍🎓'}>
                {totalCount > 0 ? t('Совпадений не найдено.') : t('В группе нет стажёров.')}
              </EmptyNote>
            </div>
          ) : (
            <div className="divide-y divide-navy-50 dark:divide-navy-800">
              {interns.map((i, idx) => {
                const beforeJoin = i.joinedAt && lesson.date && lesson.date < i.joinedAt
                const present = !!i.attendance?.[lesson.id]
                const hw = i.homework?.[lesson.id] || ''
                return (
                  <div
                    key={i.id}
                    className={
                      'px-4 sm:px-5 py-3 grid gap-3 items-start md:grid-cols-[minmax(200px,1.3fr)_auto_auto_minmax(160px,1fr)] ' +
                      (i.withdrawn ? 'opacity-60 bg-navy-50/50 dark:bg-navy-950/40' : idx % 2 ? 'bg-navy-50/30 dark:bg-navy-950/20' : '')
                    }
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Avatar name={`${i.firstName} ${i.lastName}`} size={32} />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setProfileId(i.id)}
                          title={t('Открыть анкету стажёра')}
                          className={
                            'block text-left font-semibold rounded hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-2 decoration-sky-500/40 ' +
                            (i.withdrawn ? 'line-through text-navy-400 dark:text-navy-500' : '')
                          }
                        >
                          {i.lastName} {i.firstName}
                        </button>
                        <AttendanceDots intern={i} lessons={lessons} currentId={lesson.id} />
                        {i.addedByTrainer && (
                          <span
                            className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                            title={t('Добавлен тренером, не через анкету')}
                          >
                            {t('Добавлен тренером')}
                            {i.joinedAt ? ` · ${formatDate(i.joinedAt)}` : ''}
                          </span>
                        )}
                        {i.transferredAt && (
                          <div className="mt-1">
                            <TransferBadge intern={i} />
                          </div>
                        )}
                        <WithdrawControls
                          intern={i}
                          withdrawing={withdrawing}
                          setWithdrawing={setWithdrawing}
                          restoringId={restoringId}
                          setRestoringId={setRestoringId}
                          onWithdraw={withdrawIntern}
                          onRestore={restoreIntern}
                        />
                      </div>
                    </div>

                    {beforeJoin ? (
                      <div
                        className="md:col-span-3 text-xs text-navy-400 dark:text-navy-500 italic py-1.5"
                        title={t('Стажёр добавлен позже этого занятия — не учитывается в статистике')}
                      >
                        {t('До добавления')}
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => toggleAttendance(i.id, lesson.id)}
                          className={
                            'inline-flex items-center justify-center gap-1.5 w-40 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ' +
                            (present
                              ? 'bg-success-500 text-white hover:bg-success-600'
                              : 'bg-danger-50 text-danger-500 ring-1 ring-danger-500/30 hover:bg-danger-500 hover:text-white dark:bg-danger-500/10 dark:text-danger-400')
                          }
                        >
                          {present ? '● ' + t('Присутствовал') : '○ ' + t('Отсутствовал')}
                        </button>

                        {hasHomework ? (
                          <div className="inline-flex rounded-full border border-navy-200 dark:border-navy-600 overflow-hidden text-xs font-semibold">
                            {HOMEWORK_STATUSES.map((h) => {
                              const s = HW_STYLES[h.value]
                              const on = hw === h.value
                              return (
                                <button
                                  key={h.value}
                                  onClick={() => setHomework(i.id, lesson.id, on ? '' : h.value)}
                                  title={t('ДЗ: {s}', { s: t(h.label) })}
                                  className={
                                    'px-2.5 py-1.5 border-r last:border-r-0 border-navy-200 dark:border-navy-600 whitespace-nowrap transition-colors ' +
                                    (on ? s.on : 'text-navy-500 dark:text-navy-300 ' + s.off)
                                  }
                                >
                                  {s.icon} {t(h.label)}
                                </button>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="hidden md:block" />
                        )}

                        <input
                          className="field-input text-xs py-1.5"
                          placeholder={'💬 ' + t('Комментарий')}
                          value={i.comments?.[lesson.id] || ''}
                          onChange={(e) => setComment(i.id, lesson.id, e.target.value)}
                        />
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <InternProfileDrawer
        intern={interns.find((x) => x.id === profileId) || null}
        group={group}
        lessons={lessons}
        onClose={closeProfile}
      />
    </div>
  )
}

// Мини-история посещаемости стажёра по всем занятиям: зелёный — был, красный — не был, текущее — с обводкой.
function AttendanceDots({ intern, lessons, currentId }) {
  const { t } = useI18n()
  if (lessons.length < 2) return null
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {lessons.map((l, idx) => {
        const beforeJoin = intern.joinedAt && l.date && l.date < intern.joinedAt
        const present = intern.attendance?.[l.id]
        return (
          <span
            key={l.id}
            title={`${idx + 1}. ${l.name}: ${beforeJoin ? t('До добавления') : present ? t('Присутствовал') : t('Отсутствовал')}`}
            className={
              'w-2.5 h-2.5 rounded-full ' +
              (beforeJoin ? 'bg-navy-200 dark:bg-navy-700' : present ? 'bg-success-500' : 'bg-danger-500/70') +
              (l.id === currentId ? ' ring-2 ring-offset-1 ring-sky-500 dark:ring-offset-navy-900' : '')
            }
          />
        )
      })}
    </div>
  )
}

function WithdrawControls({ intern: i, withdrawing, setWithdrawing, restoringId, setRestoringId, onWithdraw, onRestore }) {
  const { t } = useI18n()
  if (i.withdrawn) {
    return (
      <div className="mt-1 space-y-0.5">
        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-danger-50 text-danger-500 dark:bg-danger-500/10 dark:text-danger-400">
          {t('Отказался')}
          {i.withdrawnAt ? ` · ${formatDate(i.withdrawnAt)}` : ''}
        </span>
        {i.withdrawnReason && (
          <p className="text-[11px] text-navy-400 dark:text-navy-500 max-w-[220px]">{i.withdrawnReason}</p>
        )}
        {restoringId === i.id ? (
          <div className="space-y-1 text-[11px]">
            <p className="max-w-[220px]">{t('Вернуть стажёра в активное обучение?')}</p>
            <div className="flex gap-2">
              <button onClick={() => onRestore(i.id)} className="btn-primary text-[11px] px-2 py-1">
                {t('Да, вернуть')}
              </button>
              <button onClick={() => setRestoringId(null)} className="btn-secondary text-[11px] px-2 py-1">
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
    )
  }
  if (withdrawing.id === i.id) {
    return (
      <div className="mt-1 space-y-1.5 text-[11px] max-w-[240px]">
        <p>{t('Отметить как отказавшегося? Стажёр будет исключён из статистики группы, но останется в списке.')}</p>
        <input
          className="field-input text-xs py-1"
          placeholder={t('Причина (необязательно)')}
          value={withdrawing.reason}
          onChange={(e) => setWithdrawing((w) => ({ ...w, reason: e.target.value }))}
          autoFocus
        />
        <div className="flex gap-2">
          <button
            onClick={() => onWithdraw(i.id)}
            className="px-2 py-1 rounded-lg bg-danger-500 hover:bg-danger-600 text-white font-semibold"
          >
            {t('Подтвердить')}
          </button>
          <button onClick={() => setWithdrawing({ id: null, reason: '' })} className="btn-secondary text-[11px] px-2 py-1">
            {t('Отмена')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <button
      onClick={() => setWithdrawing({ id: i.id, reason: '' })}
      className="block mt-1 text-[11px] text-navy-400 hover:text-danger-500 dark:hover:text-danger-400 underline"
    >
      {t('Отказался от обучения')}
    </button>
  )
}
