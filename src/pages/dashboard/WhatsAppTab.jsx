import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../../store/StoreContext.jsx'
import { renderTemplate, renderManagerTemplate, buildWhatsAppLink } from '../../lib/whatsapp'
import { formatDate } from '../../lib/date'
import { isTrainerAdmin } from '../../lib/roles'
import { filterInternsBySearch } from '../../lib/internSearch'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'
import { copyText } from '../../lib/clipboard'
import Avatar from '../../components/Avatar.jsx'
import { EmptyNote, MiniBar, PageHero, Panel, Pill, SearchBox, SegTabs } from '../../components/ui/Page.jsx'

// «Написать» только открывает WhatsApp — сайт не знает, ушло ли сообщение на самом деле.
// Поэтому отметку «Отправлено» тренер ставит сам, отдельной кнопкой, после реальной отправки.
function SentBadge({ sentAt, onReset, onMark }) {
  const { t } = useI18n()
  if (!sentAt) {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-navy-100 text-navy-500 dark:bg-navy-800 dark:text-navy-400 whitespace-nowrap">
          {t('Не отправлено')}
        </span>
        <button
          onClick={onMark}
          title={t('Нажмите, когда сообщение действительно отправлено в WhatsApp')}
          className="px-2 py-1 rounded-full text-xs font-semibold border border-success-500 text-success-600 hover:bg-success-50 dark:text-success-500 dark:hover:bg-success-500/10 whitespace-nowrap"
        >
          ✓ {t('Отправил(а)')}
        </button>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="px-2 py-1 rounded-full text-xs font-semibold bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-500 whitespace-nowrap">
        ✓ {t('Отправлено {date}', { date: formatDate(sentAt) })}
      </span>
      <button onClick={onReset} title={t('Отметить как неотправленное')} className="text-navy-400 hover:text-navy-600 dark:hover:text-navy-200 text-xs">
        ✕
      </button>
    </span>
  )
}

// Строка-карточка получателя: слева цветная полоска (зелёная — отправлено).
function RecipientRow({ title, lines, sentAt, onMark, onReset, href }) {
  const { t } = useI18n()
  return (
    <div
      className={
        'flex flex-wrap items-center gap-3 rounded-xl border border-l-4 bg-white dark:bg-navy-900 px-3 py-2.5 ' +
        (sentAt
          ? 'border-navy-100 dark:border-navy-800 border-l-success-500'
          : 'border-navy-100 dark:border-navy-800 border-l-navy-300 dark:border-l-navy-600')
      }
    >
      <Avatar name={title} size={36} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-sm truncate">{title}</div>
        <div className="flex flex-wrap gap-x-3 text-xs text-navy-500 dark:text-navy-400">
          {lines.filter(Boolean).map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      </div>
      <SentBadge sentAt={sentAt} onMark={onMark} onReset={onReset} />
      <a href={href} target="_blank" rel="noreferrer" className="btn-success text-xs px-3 py-1.5 whitespace-nowrap">
        💬 {t('Написать')}
      </a>
    </div>
  )
}

// Номер в виде +77001234567 — так его понимает WhatsApp. 8XXXXXXXXXX и номера без кода приводятся к +7.
function normalizePhone(phone) {
  let d = (phone || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1)
  if (d.length === 10) d = '7' + d
  return '+' + d
}

// Номера стажёров группы по порядку (как в списке ниже) — чтобы скопировать и отправить в WhatsApp.
function PhoneListPanel({ interns }) {
  const { t } = useI18n()
  const [withNames, setWithNames] = useState(false)
  const [copied, setCopied] = useState(null)
  const rows = interns.map((i) => ({ id: i.id, name: `${i.lastName} ${i.firstName}`.trim(), phone: normalizePhone(i.phone) }))
  const withPhone = rows.filter((r) => r.phone)
  const missing = rows.filter((r) => !r.phone)
  const text = withPhone.map((r) => (withNames ? `${r.phone} — ${r.name}` : r.phone)).join('\n')

  async function copy() {
    const ok = await copyText(text)
    setCopied(ok ? 'ok' : 'error')
    setTimeout(() => setCopied(null), 2000)
  }

  return (
    <Panel
      icon="📋"
      tone="bg-success-500"
      title={t('Номера стажёров')}
      sub={t('{n} номеров по порядку — скопируйте и отправьте в WhatsApp', { n: withPhone.length })}
      right={
        <button
          type="button"
          onClick={copy}
          disabled={withPhone.length === 0}
          className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-success-500 text-white hover:bg-success-600 disabled:opacity-60 whitespace-nowrap"
        >
          {copied === 'ok' ? '✓ ' + t('Скопировано') : copied === 'error' ? t('Не удалось скопировать') : '📋 ' + t('Скопировать номера')}
        </button>
      }
    >
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={withNames} onChange={(e) => setWithNames(e.target.checked)} className="w-4 h-4" />
          {t('Добавить ФИО рядом с номером')}
        </label>
        <ol className="rounded-xl border border-navy-100 dark:border-navy-800 bg-navy-50/50 dark:bg-navy-950/40 divide-y divide-navy-100 dark:divide-navy-800 max-h-72 overflow-y-auto font-mono text-sm select-all">
          {withPhone.map((r, idx) => (
            <li key={r.id} className="flex gap-3 px-3 py-1.5">
              <span className="w-6 text-right text-navy-400 select-none">{idx + 1}.</span>
              <span>{r.phone}</span>
              {withNames && <span className="font-sans text-navy-500 dark:text-navy-400">— {r.name}</span>}
            </li>
          ))}
        </ol>
        {missing.length > 0 && (
          <p className="text-xs text-warning-600 dark:text-warning-500">
            ⚠ {t('Без номера телефона:')} {missing.map((r) => r.name).join(', ')}
          </p>
        )}
      </div>
    </Panel>
  )
}

// Шаблоны сообщений — это текст, который уходит стажёрам и руководителям (данные, а не интерфейс), поэтому не переводятся.
const DEFAULT_TEMPLATE =
  'Здравствуйте, {name}! Вы зачислены в группу {group} адаптационной программы для стажёров ({title}). Ждём вас на первом занятии!'

const DEFAULT_MANAGER_TEMPLATE =
  'Здравствуйте, {managerName}! Меня зовут {trainerName}, я бизнес-тренер Корпоративного университета Kazakhtelecom. ' +
  'Ваш сотрудник {name} начал обучение по адаптационной программе (группа {group}) с {startDate}. Буду сопровождать ' +
  'его на протяжении всей программы и держать вас в курсе прогресса. Мои контакты: {trainerPhone}.'

export default function WhatsAppTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const { settings, groups, interns: allInterns, trainers } = data
  const template = settings.whatsappTemplate ?? DEFAULT_TEMPLATE
  const managerTemplate = settings.whatsappManagerTemplate ?? DEFAULT_MANAGER_TEMPLATE

  const [search, setSearch] = useState('')
  // ?group=…&audience=managers — переход из «Что сделать сегодня».
  const [params] = useSearchParams()
  const [pickedGroupId, setPickedGroupId] = useState(() => params.get('group'))
  const isAdmin = isTrainerAdmin(currentTrainer)
  const [pickedTrainerId, setPickedTrainerId] = useState(null)
  const [audience, setAudience] = useState(() => (params.get('audience') === 'managers' ? 'managers' : 'interns'))
  const [showTemplate, setShowTemplate] = useState(false)

  // Тренер видит только свои активные группы. Главный тренер выбирает, чьи группы смотреть (по умолчанию — свои).
  const activeGroups = groups.filter((g) => !g.archived)
  const trainersWithGroups = trainers
    .filter((tr) => tr.id === currentTrainer?.id || activeGroups.some((g) => g.ownerId === tr.id))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'))
  const viewedTrainerId = isAdmin && pickedTrainerId ? pickedTrainerId : currentTrainer?.id

  const myGroups = activeGroups
    .filter((g) => g.ownerId === viewedTrainerId)
    .sort(compareGroupsFresh)
  const selectedGroup = myGroups.find((g) => g.id === pickedGroupId) || myGroups[0] || null
  const interns = selectedGroup
    ? allInterns
        .filter((i) => i.groupId === selectedGroup.id && !i.withdrawn)
        .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
    : []

  // АП считается начавшейся с даты закрытия сбора группы — до этого момента руководителю нечего сообщить.
  const groupStarted = !!selectedGroup && !selectedGroup.isOpen && !!selectedGroup.endDate
  const managerInterns = groupStarted ? interns : []

  const visibleInterns = filterInternsBySearch(interns, search)
  const visibleManagerInterns = filterInternsBySearch(managerInterns, search)

  const sentInterns = interns.filter((i) => i.whatsappSentAt).length
  const sentManagers = managerInterns.filter((i) => i.whatsappManagerSentAt).length

  function setTemplate(value) {
    update((prev) => ({ ...prev, settings: { ...prev.settings, whatsappTemplate: value } }))
  }

  function setManagerTemplate(value) {
    update((prev) => ({ ...prev, settings: { ...prev.settings, whatsappManagerTemplate: value } }))
  }

  function markSent(internId, field) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === internId ? { ...i, [field]: new Date().toISOString() } : i)),
    }))
  }

  function resetSent(internId, field) {
    update((prev) => ({
      ...prev,
      interns: prev.interns.map((i) => (i.id === internId ? { ...i, [field]: null } : i)),
    }))
  }

  const viewedTrainer = trainers.find((tr) => tr.id === viewedTrainerId)

  const hero = (
    <PageHero
      icon="💬"
      gradient="green"
      title={t('Рассылка WhatsApp')}
      subtitle={t('Сообщения стажёрам и их руководителям. «Написать» открывает WhatsApp, а после отправки нажмите «✓ Отправил(а)».')}
      tiles={
        selectedGroup
          ? [
              { icon: '👥', accent: 'bg-sky-400/30', label: t('Стажёров в группе'), value: interns.length },
              { icon: '✉️', accent: 'bg-success-500/40', label: t('Стажёрам отправлено'), value: `${sentInterns} / ${interns.length}` },
              {
                icon: '👔',
                accent: 'bg-violet-400/40',
                label: t('Руководителям отправлено'),
                value: groupStarted ? `${sentManagers} / ${managerInterns.length}` : '—',
              },
              {
                icon: '⏳',
                accent: 'bg-warning-500/40',
                label: t('Осталось отправить'),
                value: interns.length - sentInterns + (groupStarted ? managerInterns.length - sentManagers : 0),
              },
            ]
          : null
      }
    />
  )

  const pickers = (
    <Panel>
      {isAdmin && (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-navy-400">{t('Тренер')}</div>
          <div className="flex flex-wrap gap-2">
            {trainersWithGroups.map((tr) => (
              <Pill
                key={tr.id}
                active={tr.id === viewedTrainerId}
                activeClass="bg-violet-500 text-white border-violet-500"
                onClick={() => {
                  setPickedTrainerId(tr.id)
                  setPickedGroupId(null)
                }}
              >
                <Avatar src={tr.photo} name={tr.name} position={tr.photoPosition} size={20} />
                {tr.name}
                {tr.id === currentTrainer?.id ? ` (${t('я')})` : ''}
              </Pill>
            ))}
          </div>
        </div>
      )}
      {myGroups.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-navy-400">{t('Группа')}</div>
          <div className="flex flex-wrap gap-2">
            {myGroups.map((g) => (
              <Pill key={g.id} active={g.id === selectedGroup?.id} onClick={() => setPickedGroupId(g.id)}>
                🗂 {g.name}
                {g.isOpen && <span className="text-[10px] font-bold uppercase opacity-80">· {t('сбор')}</span>}
              </Pill>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )

  if (myGroups.length === 0) {
    return (
      <div className="space-y-5">
        {hero}
        {isAdmin && pickers}
        <EmptyNote icon="📭">
          {viewedTrainerId === currentTrainer?.id ? t('У вас нет активных групп.') : t('У этого тренера нет активных групп.')}
        </EmptyNote>
      </div>
    )
  }

  const isManagers = audience === 'managers'

  return (
    <div className="space-y-5">
      {hero}
      {pickers}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegTabs
          value={audience}
          onChange={setAudience}
          items={[
            { key: 'interns', icon: '🎓', label: t('Стажёрам'), count: interns.length },
            { key: 'managers', icon: '👔', label: t('Руководителям стажёров'), count: managerInterns.length },
          ]}
        />
        <SearchBox value={search} onChange={setSearch} placeholder={t('Поиск по ФИО, email, телефону...')} />
      </div>

      <Panel
        icon="✏️"
        tone="bg-sky-500"
        title={t('Шаблон сообщения')}
        sub={isManagers ? t('Руководителям стажёров') : t('Стажёрам')}
        right={
          <button
            type="button"
            onClick={() => setShowTemplate((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300"
          >
            {showTemplate ? t('Свернуть') + ' ▴' : t('Изменить') + ' ▾'}
          </button>
        }
      >
        {showTemplate ? (
          <div className="space-y-2">
            <textarea
              className="field-input min-h-[120px]"
              value={isManagers ? managerTemplate : template}
              onChange={(e) => (isManagers ? setManagerTemplate(e.target.value) : setTemplate(e.target.value))}
            />
            <p className="text-xs text-navy-400 dark:text-navy-500">
              {t('Доступные подстановки:')}{' '}
              {isManagers ? (
                <>
                  <code>{'{managerName}'}</code>, <code>{'{name}'}</code>, <code>{'{group}'}</code>, <code>{'{startDate}'}</code>,{' '}
                  <code>{'{trainerName}'}</code>, <code>{'{trainerPhone}'}</code>, <code>{'{trainerEmail}'}</code>
                </>
              ) : (
                <>
                  <code>{'{name}'}</code>, <code>{'{group}'}</code>, <code>{'{title}'}</code>
                </>
              )}
            </p>
          </div>
        ) : (
          <p className="text-sm text-navy-500 dark:text-navy-400 line-clamp-2 italic">«{isManagers ? managerTemplate : template}»</p>
        )}
      </Panel>

      {!isManagers && interns.length > 0 && <PhoneListPanel interns={interns} />}

      {!isManagers && (
        <div className="space-y-2">
          {interns.length > 0 && <MiniBar value={sentInterns} total={interns.length} />}
          {interns.length === 0 ? (
            <EmptyNote icon="🧑‍🎓">{t('В этой группе пока нет стажёров.')}</EmptyNote>
          ) : visibleInterns.length === 0 ? (
            <EmptyNote icon="🔍">{t('Совпадений не найдено')}</EmptyNote>
          ) : (
            visibleInterns.map((i) => (
              <RecipientRow
                key={i.id}
                title={`${i.lastName} ${i.firstName}`}
                lines={[i.phone && '📞 ' + i.phone, selectedGroup?.name && '🗂 ' + selectedGroup.name]}
                sentAt={i.whatsappSentAt}
                onMark={() => markSent(i.id, 'whatsappSentAt')}
                onReset={() => resetSent(i.id, 'whatsappSentAt')}
                href={buildWhatsAppLink(i.phone, renderTemplate(template, i, selectedGroup?.name ?? '—'))}
              />
            ))
          )}
        </div>
      )}

      {isManagers && (
        <div className="space-y-2">
          {managerInterns.length > 0 && <MiniBar value={sentManagers} total={managerInterns.length} color="bg-violet-500" />}
          {managerInterns.length === 0 ? (
            <EmptyNote icon="⏳">
              {t('Сбор в эту группу ещё не закрыт — рассылка руководителям станет доступна, когда группа закроется и начнётся обучение.')}
            </EmptyNote>
          ) : visibleManagerInterns.length === 0 ? (
            <EmptyNote icon="🔍">{t('Совпадений не найдено')}</EmptyNote>
          ) : (
            visibleManagerInterns.map((i) => {
              const trainer = trainers.find((tr) => tr.id === selectedGroup?.ownerId) || viewedTrainer || currentTrainer
              const text = renderManagerTemplate(managerTemplate, i, selectedGroup?.name, selectedGroup?.endDate, trainer)
              return (
                <RecipientRow
                  key={i.id}
                  title={i.managerName || '—'}
                  lines={[`🎓 ${t('Стажёр')}: ${i.lastName} ${i.firstName}`, i.managerContact && '📞 ' + i.managerContact]}
                  sentAt={i.whatsappManagerSentAt}
                  onMark={() => markSent(i.id, 'whatsappManagerSentAt')}
                  onReset={() => resetSent(i.id, 'whatsappManagerSentAt')}
                  href={buildWhatsAppLink(i.managerContact, text)}
                />
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
