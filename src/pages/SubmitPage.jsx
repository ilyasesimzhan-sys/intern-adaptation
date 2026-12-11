import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/StoreContext.jsx'
import { KZ_CITIES, DEPARTMENTS, GROUP_CAPACITY, REGIONS } from '../lib/constants'
import { uid } from '../store/defaultData'
import { openGroupsWithSpace } from '../lib/groups'
import { emptyExamAnswers, emptyExamQuestions } from '../lib/exam'
import { withProperNames } from '../lib/nameCase'
import { formatDate } from '../lib/date'
import ThemeToggle from '../components/ThemeToggle.jsx'
import SearchSelect from '../components/SearchSelect.jsx'
import { msg, useI18n } from '../i18n/I18nContext.jsx'

const EMPTY_FORM = {
  lastName: '',
  firstName: '',
  email: '',
  region: '',
  department: '',
  position: '',
  phone: '',
  managerName: '',
  managerContact: '',
  sdn: '',
  city: '',
  cityOther: '',
}

// Незаполненное поле подсвечивается красным (правило с data-field-error в index.css), под ним — эта подпись.
// В errors хранится русский текст-ключ, а переводится он при отрисовке — так ошибки меняют язык вместе с интерфейсом.
const REQUIRED = msg('Заполнение обязательно')
const PHONE_ERROR = msg('Введите номер полностью, пример: +77077777777')

// Анкета разбита на короткие шаги. fields — какие поля проверяются перед переходом к следующему шагу.
const STEPS = [
  { key: 'group', icon: '👥', title: msg('Группа'), hint: msg('Выберите группу, в которую идёт стажёр'), fields: ['groupId'] },
  {
    key: 'intern',
    icon: '👤',
    title: msg('Стажёр'),
    hint: msg('Как зовут стажёра и как с ним связаться'),
    fields: ['lastName', 'firstName', 'email', 'phone'],
  },
  {
    key: 'work',
    icon: '🏢',
    title: msg('Место работы'),
    hint: msg('Где будет работать стажёр'),
    fields: ['region', 'department', 'position', 'city', 'cityOther'],
  },
  {
    key: 'manager',
    icon: '🧑‍💼',
    title: msg('Руководитель'),
    hint: msg('Кто отвечает за стажёра на месте'),
    fields: ['managerName', 'managerContact'],
  },
  { key: 'review', icon: '✅', title: msg('Проверка'), hint: msg('Проверьте данные и отправьте анкету'), fields: [] },
]

// Подсказка справа от анкеты на большом экране: какие данные понадобятся на каждом шаге.
const NEEDS = [
  { title: msg('Стажёр'), text: msg('ФИО, электронная почта и телефон стажёра') },
  { title: msg('Место работы'), text: msg('Регион, подразделение, должность и город') },
  { title: msg('Руководитель'), text: msg('Ваши ФИО и номер телефона') },
]

function Shell({ children }) {
  return (
    <div className="relative overflow-x-hidden min-h-screen bg-gradient-to-b from-navy-50 to-white dark:from-navy-950 dark:to-navy-900">
      <div className="h-44 sm:h-52 bg-gradient-to-br from-navy-900 via-navy-700 to-sky-600 absolute inset-x-0 top-0" aria-hidden>
        <div className="absolute -right-10 -top-16 w-64 h-64 rounded-full bg-white/10" />
        <div className="absolute left-1/3 -bottom-24 w-48 h-48 rounded-full bg-white/10" />
      </div>
      <div className="relative max-w-xl lg:max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">{children}</div>
    </div>
  )
}

function TopBar({ t }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <Link to="/" className="text-sm text-white/80 hover:text-white">
        {t('← На главную')}
      </Link>
      <ThemeToggle className="!bg-white/10 !border-white/30 !text-white hover:!bg-white/20" />
    </div>
  )
}

function ResultCard({ icon, iconClass, title, titleClass, children }) {
  return (
    <div className="card text-center shadow-xl py-8 max-w-xl mx-auto">
      <div className={'w-16 h-16 rounded-full grid place-items-center text-3xl mx-auto mb-4 animate-pop ' + iconClass}>{icon}</div>
      <h1 className={'text-2xl font-extrabold font-display mb-2 ' + (titleClass || '')}>{title}</h1>
      {children}
    </div>
  )
}

export default function SubmitPage() {
  const { t } = useI18n()
  const { data, update } = useStore()
  const [searchParams] = useSearchParams()
  const openGroups = openGroupsWithSpace(data.groups, data.interns)
  const preselected = searchParams.get('group')

  const [form, setForm] = useState(EMPTY_FORM)
  const [groupId, setGroupId] = useState(
    preselected && openGroups.some((g) => g.id === preselected) ? preselected : '',
  )
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(null)
  const topRef = useRef(null)

  // Если выбрана единственная открытая группа — подставляем её сразу, руководителю остаётся нажать «Далее».
  useEffect(() => {
    if (!groupId && openGroups.length === 1) setGroupId(openGroups[0].id)
  }, [groupId, openGroups.length]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [step])

  function clearError(field) {
    setErrors((errs) => {
      if (!errs[field]) return errs
      const { [field]: _, ...rest } = errs
      return rest
    })
  }

  function handleChange(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
    clearError(field)
  }

  function handlePhoneChange(field, raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 10)
    handleChange(field, digits ? '+7' + digits : '')
  }

  function validate() {
    const errs = {}
    for (const key of Object.keys(EMPTY_FORM)) {
      if (key === 'cityOther' || key === 'sdn') continue
      if (!form[key].trim()) errs[key] = REQUIRED
    }
    if (form.city === 'Другой' && !form.cityOther.trim()) {
      errs.cityOther = REQUIRED
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = msg('Некорректный email')
    }
    if (form.phone && !/^\+7\d{10}$/.test(form.phone)) {
      errs.phone = PHONE_ERROR
    }
    if (form.managerContact && !/^\+7\d{10}$/.test(form.managerContact)) {
      errs.managerContact = PHONE_ERROR
    }
    if (!groupId) errs.groupId = REQUIRED
    else if (!openGroups.some((g) => g.id === groupId)) {
      errs.groupId = msg('Группа уже закрылась или заполнилась, выберите другую')
    }
    return errs
  }

  function errorsForStep(idx) {
    const all = validate()
    const out = {}
    for (const f of STEPS[idx].fields) if (all[f]) out[f] = all[f]
    return out
  }

  function scrollToError() {
    setTimeout(() => {
      document.querySelector('[data-field-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 0)
  }

  function goNext() {
    const errs = errorsForStep(step)
    setErrors(errs)
    if (Object.keys(errs).length > 0) return scrollToError()
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  function goTo(idx) {
    // Вперёд можно только через «Далее» (с проверкой), назад — в любой пройденный шаг.
    if (idx < step) {
      setErrors({})
      setStep(idx)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (step < STEPS.length - 1) return goNext()

    const errs = validate()
    if (Object.keys(errs).length > 0) {
      const badStep = STEPS.findIndex((s) => s.fields.some((f) => errs[f]))
      const stepErrs = {}
      for (const f of STEPS[badStep].fields) if (errs[f]) stepErrs[f] = errs[f]
      setErrors(stepErrs)
      setStep(badStep)
      return scrollToError()
    }

    const group = openGroups.find((g) => g.id === groupId)
    const fullName = withProperNames({ lastName: form.lastName, firstName: form.firstName })
    update((prev) => {
      const stillOpen = openGroupsWithSpace(prev.groups, prev.interns).some((g) => g.id === groupId)
      if (!stillOpen) return prev
      const { cityOther, ...rest } = form
      return {
        ...prev,
        interns: [
          ...prev.interns,
          {
            id: uid(),
            // ФИО сохраняются в обычном написании, даже если анкету заполнили заглавными буквами.
            ...withProperNames(rest),
            city: form.city === 'Другой' ? cityOther.trim() : form.city,
            groupId,
            attendance: {},
            homework: {},
            comments: {},
            examQuestions: emptyExamQuestions(),
            examAnswers: emptyExamAnswers(),
            createdAt: new Date().toISOString(),
          },
        ],
      }
    })
    setSubmitted({ name: `${fullName.lastName} ${fullName.firstName}`.trim(), groupName: group?.name || '' })
  }

  function startAnother() {
    setForm(EMPTY_FORM)
    setErrors({})
    setSubmitted(null)
    setStep(0)
  }

  if (openGroups.length === 0 && !submitted) {
    return (
      <Shell>
        <TopBar t={t} />
        <ResultCard icon="🔒" iconClass="bg-navy-100 dark:bg-navy-800" title={t('Приём анкет закрыт')}>
          <p className="text-navy-500 dark:text-navy-400 mb-5">
            {t('Сейчас нет ни одной открытой группы. Обратитесь к тренеру за информацией о следующем наборе.')}
          </p>
          <Link to="/" className="btn-secondary">
            {t('На главную')}
          </Link>
        </ResultCard>
      </Shell>
    )
  }

  if (submitted) {
    return (
      <Shell>
        <TopBar t={t} />
        <ResultCard
          icon="🎉"
          iconClass="bg-success-50 dark:bg-success-500/10 ring-8 ring-success-50/50 dark:ring-success-500/5"
          title={t('Анкета отправлена')}
          titleClass="text-success-600 dark:text-success-500"
        >
          <p className="text-navy-500 dark:text-navy-400">{t('Спасибо! Данные стажёра приняты.')}</p>
          {submitted.name && (
            <div className="mt-4 inline-flex flex-col items-center rounded-xl bg-navy-50 dark:bg-navy-800/60 px-5 py-3">
              <span className="font-semibold">{submitted.name}</span>
              {submitted.groupName && <span className="text-sm text-navy-500 dark:text-navy-400">{submitted.groupName}</span>}
            </div>
          )}
          <div className="flex flex-col sm:flex-row justify-center gap-3 mt-6">
            {openGroups.length > 0 && (
              <button type="button" className="btn-primary" onClick={startAnother}>
                {t('＋ Заполнить анкету ещё на одного стажёра')}
              </button>
            )}
            <Link to="/" className="btn-secondary">
              {t('На главную')}
            </Link>
          </div>
        </ResultCard>
      </Shell>
    )
  }

  function FieldError({ field }) {
    return errors[field] ? (
      <p data-field-error className="text-danger-500 text-xs mt-1">
        {t(errors[field])}
      </p>
    ) : null
  }

  function renderField({ key, label, type, placeholder, autoComplete }) {
    return (
      <div key={key}>
        <label className="field-label">{label}</label>
        <input
          type={type || 'text'}
          className="field-input"
          value={form[key]}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(e) => handleChange(key, e.target.value)}
        />
        <FieldError field={key} />
      </div>
    )
  }

  function renderPhoneField(key, label) {
    return (
      <div key={key}>
        <label className="field-label">{label}</label>
        <div className="flex">
          <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-navy-200 dark:border-navy-600 bg-navy-50 dark:bg-navy-800 text-sm text-navy-500 dark:text-navy-400">
            +7
          </span>
          <input
            type="tel"
            inputMode="numeric"
            className="field-input rounded-l-none"
            value={form[key].replace(/^\+7/, '')}
            onChange={(e) => handlePhoneChange(key, e.target.value)}
            placeholder="7077777777"
          />
        </div>
        <FieldError field={key} />
      </div>
    )
  }

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1
  const percent = Math.round(((step + 1) / STEPS.length) * 100)
  const selectedGroup = openGroups.find((g) => g.id === groupId)
  const regionLabel = REGIONS.find((r) => r.value === form.region)?.label
  const shown = withProperNames(form)
  const cityValue = form.city === 'Другой' ? form.cityOther : form.city

  const reviewSections = [
    { step: 0, icon: '👥', title: t('Группа'), rows: [[t('Группа'), selectedGroup?.name]] },
    {
      step: 1,
      icon: '👤',
      title: t('Стажёр'),
      rows: [
        [t('Фамилия'), shown.lastName],
        [t('Имя'), shown.firstName],
        [t('Электронная почта'), form.email],
        [t('Контактный телефон'), form.phone],
      ],
    },
    {
      step: 2,
      icon: '🏢',
      title: t('Место работы'),
      rows: [
        [t('Регион'), regionLabel ? t(regionLabel) : ''],
        [t('Подразделение'), form.department],
        [t('Должность'), form.position],
        [t('Город/район'), cityValue],
      ],
    },
    {
      step: 3,
      icon: '🧑‍💼',
      title: t('Руководитель'),
      rows: [
        [t('ФИО руководителя'), shown.managerName],
        [t('Контакты руководителя'), form.managerContact],
        [t('СДН'), form.sdn],
      ],
    },
  ]

  return (
    <Shell>
      <div ref={topRef} className="scroll-mt-4" />
      <TopBar t={t} />

      <div className="text-white mb-5">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold font-display">{t('Анкета стажёра')}</h1>
        <p className="text-white/80 text-sm lg:text-base mt-1">{t('Заполняет руководитель стажёра. Это займёт пару минут.')}</p>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:items-start">
      <div className="card shadow-xl !p-0 overflow-hidden lg:[&_.field-input]:text-base lg:[&_.field-input]:py-3 lg:[&_.field-label]:text-[15px] lg:[&_.field-label]:mb-1.5">
        {/* Прогресс: шаги-кружки и полоска */}
        <div className="px-5 lg:px-8 pt-5 lg:pt-6 pb-4 border-b border-navy-100 dark:border-navy-800">
          <div className="flex items-center justify-between text-xs lg:text-sm font-medium text-navy-500 dark:text-navy-400 mb-2">
            <span>{t('Шаг {n} из {total}', { n: step + 1, total: STEPS.length })}</span>
            <span>{percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-navy-100 dark:bg-navy-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-navy-600 to-sky-500 transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <ol className="mt-4 grid grid-cols-5 gap-1">
            {STEPS.map((s, idx) => {
              const done = idx < step
              const active = idx === step
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => goTo(idx)}
                    disabled={idx >= step}
                    className="w-full flex flex-col items-center gap-1 disabled:cursor-default group"
                  >
                    <span
                      className={
                        'w-9 h-9 lg:w-12 lg:h-12 rounded-full grid place-items-center text-base lg:text-xl transition-all ' +
                        (active
                          ? 'bg-gradient-to-br from-navy-700 to-sky-500 text-white shadow-md ring-4 ring-sky-100 dark:ring-sky-500/20 scale-110'
                          : done
                            ? 'bg-success-500 text-white group-hover:brightness-110'
                            : 'bg-navy-100 dark:bg-navy-800 text-navy-400 grayscale opacity-70')
                      }
                    >
                      {done ? '✓' : s.icon}
                    </span>
                    <span
                      className={
                        'text-[11px] lg:text-sm leading-tight text-center break-words max-w-full ' + (active ? '' : 'hidden sm:block ') +
                        (active ? 'font-semibold text-navy-800 dark:text-white' : 'text-navy-400 dark:text-navy-500')
                      }
                    >
                      {t(s.title)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 lg:p-8 space-y-5 lg:space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 lg:w-14 lg:h-14 shrink-0 rounded-2xl bg-sky-50 dark:bg-sky-500/10 grid place-items-center text-2xl lg:text-3xl">
              {current.icon}
            </span>
            <div>
              <h2 className="text-lg lg:text-2xl font-bold font-display leading-tight">{t(current.title)}</h2>
              <p className="text-sm lg:text-base text-navy-500 dark:text-navy-400">{t(current.hint)}</p>
            </div>
          </div>

          <div key={step} className="space-y-4 animate-fadein">
            {current.key === 'group' && (
              <div className="space-y-2">
                {openGroups.map((g) => {
                  const left = GROUP_CAPACITY - g.count
                  const active = g.id === groupId
                  return (
                    <button
                      type="button"
                      key={g.id}
                      onClick={() => {
                        setGroupId(g.id)
                        clearError('groupId')
                      }}
                      className={
                        'w-full text-left rounded-xl border-2 p-4 lg:p-5 flex items-center gap-3 transition-all ' +
                        (active
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10 shadow-sm'
                          : 'border-navy-100 dark:border-navy-700 hover:border-sky-300 hover:bg-navy-50/60 dark:hover:bg-navy-800/50')
                      }
                    >
                      <span
                        className={
                          'w-6 h-6 shrink-0 rounded-full border-2 grid place-items-center ' +
                          (active ? 'border-sky-500 bg-sky-500 text-white' : 'border-navy-300 dark:border-navy-600')
                        }
                      >
                        {active && <span className="text-xs">✓</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold lg:text-lg">{g.name}</span>
                        <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-500 dark:text-navy-400 mt-0.5">
                          <span className={left <= 3 ? 'text-warning-600 font-medium' : ''}>
                            🪑 {t('осталось мест: {n}', { n: left })}
                          </span>
                          {g.endDate && <span>⏳ {t('приём до {date}', { date: formatDate(g.endDate) })}</span>}
                        </span>
                      </span>
                    </button>
                  )
                })}
                <FieldError field="groupId" />
              </div>
            )}

            {current.key === 'intern' && (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  {renderField({ key: 'lastName', label: t('Фамилия'), autoComplete: 'off' })}
                  {renderField({ key: 'firstName', label: t('Имя'), autoComplete: 'off' })}
                </div>
                {renderField({ key: 'email', label: t('Электронная почта'), type: 'email', placeholder: 'name@mail.kz', autoComplete: 'off' })}
                {renderPhoneField('phone', t('Контактный телефон'))}
              </>
            )}

            {current.key === 'work' && (
              <div className="grid lg:grid-cols-2 gap-4">
                <div>
                  <label className="field-label">{t('Регион')}</label>
                  <select className="field-input" value={form.region} onChange={(e) => handleChange('region', e.target.value)}>
                    <option value="">{t('Выберите регион')}</option>
                    {REGIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {t(r.label)}
                      </option>
                    ))}
                  </select>
                  <FieldError field="region" />
                </div>

                <div>
                  <label className="field-label">{t('Подразделение')}</label>
                  <select
                    className="field-input"
                    value={form.department}
                    onChange={(e) => handleChange('department', e.target.value)}
                  >
                    <option value="">{t('Выберите подразделение')}</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <FieldError field="department" />
                </div>

                {renderField({ key: 'position', label: t('Должность') })}

                <div>
                  <label className="field-label">{t('Город/район')}</label>
                  <SearchSelect
                    value={form.city}
                    onChange={(city) => handleChange('city', city)}
                    options={KZ_CITIES}
                    optionLabel={(city) => (city === 'Другой' ? t('Другой') : city)}
                    placeholder={t('Выберите или начните вводить город/район')}
                  />
                  <FieldError field="city" />
                </div>

                {form.city === 'Другой' && renderField({ key: 'cityOther', label: t('Укажите город или село') })}
              </div>
            )}

            {current.key === 'manager' && (
              <div className="grid lg:grid-cols-2 gap-4">
                {renderField({ key: 'managerName', label: t('ФИО руководителя') })}
                {renderPhoneField('managerContact', t('Контакты руководителя'))}
                <div className="lg:col-span-2">
                  {renderField({ key: 'sdn', label: t('СДН стажёра (логин), если уже выдан'), placeholder: t('Можно оставить пустым') })}
                  <p className="mt-1 text-xs text-navy-400 dark:text-navy-500">{t('По СДН стажёру откроют доступ в базу знаний Qbox. Пароль не указывайте.')}</p>
                </div>
              </div>
            )}

            {current.key === 'review' && (
              <div className="grid lg:grid-cols-2 gap-3">
                {reviewSections.map((sec) => (
                  <div key={sec.step} className="rounded-xl border border-navy-100 dark:border-navy-700 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2 bg-navy-50 dark:bg-navy-800/60">
                      <span className="text-sm font-semibold">
                        {sec.icon} {sec.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => goTo(sec.step)}
                        className="text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400"
                      >
                        ✏️ {t('Изменить')}
                      </button>
                    </div>
                    <dl className="px-4 py-2 divide-y divide-navy-50 dark:divide-navy-800">
                      {sec.rows.map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-4 py-1.5 text-sm">
                          <dt className="text-navy-500 dark:text-navy-400 shrink-0">{label}</dt>
                          <dd className="font-medium text-right break-words min-w-0">{value || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            {step > 0 && (
              <button type="button" className="btn-secondary" onClick={() => goTo(step - 1)}>
                {t('← Назад')}
              </button>
            )}
            <button type="submit" className={'btn-primary flex-1 lg:py-3 lg:text-base ' + (isLast ? '!bg-success-600 hover:!bg-success-500' : '')}>
              {isLast ? t('Отправить анкету') + ' ✓' : t('Далее →')}
            </button>
          </div>
        </form>
      </div>

      <aside className="hidden lg:block space-y-4">
        <div className="card shadow-xl">
          <h3 className="font-display font-bold mb-3">🧾 {t('Что понадобится')}</h3>
          <ul className="space-y-3 text-sm">
            {NEEDS.map((n, idx) => (
              <li key={n.title} className="flex gap-3">
                <span
                  className={
                    'w-7 h-7 shrink-0 rounded-full grid place-items-center text-xs font-bold ' +
                    (idx + 1 < step ? 'bg-success-500 text-white' : idx + 1 === step ? 'bg-sky-500 text-white' : 'bg-navy-100 dark:bg-navy-800 text-navy-500')
                  }
                >
                  {idx + 1 < step ? '✓' : idx + 1}
                </span>
                <span>
                  <span className="block font-semibold">{t(n.title)}</span>
                  <span className="text-navy-500 dark:text-navy-400">{t(n.text)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Link
          to="/?video=1"
          className="card shadow-xl flex items-center gap-3 hover:-translate-y-0.5 transition-transform"
        >
          <span className="w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br from-violet-500 to-sky-500 text-white grid place-items-center text-lg">▶</span>
          <span className="text-sm">
            <span className="block font-semibold">{t('Не уверены, как заполнить?')}</span>
            <span className="text-navy-500 dark:text-navy-400">{t('Посмотрите видео-инструкцию — меньше двух минут.')}</span>
          </span>
        </Link>
      </aside>
      </div>

      <p className="text-center text-xs text-navy-400 dark:text-navy-500 mt-4">{t('Все поля обязательны.')}</p>
    </Shell>
  )
}
