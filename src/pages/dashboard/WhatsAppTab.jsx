import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { renderTemplate, renderManagerTemplate, buildWhatsAppLink } from '../../lib/whatsapp'
import { formatDate } from '../../lib/date'
import { isTrainerAdmin } from '../../lib/roles'
import { filterInternsBySearch } from '../../lib/internSearch'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { compareGroupsFresh } from '../../lib/groupOrder'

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
          className="px-2 py-1 rounded-full text-xs font-semibold border border-success-500 text-success-600 hover:bg-success-50 dark:text-success-400 dark:hover:bg-success-500/10 whitespace-nowrap"
        >
          ✓ {t('Отправил(а)')}
        </button>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="px-2 py-1 rounded-full text-xs font-semibold bg-success-50 text-success-600 dark:bg-success-500/10 dark:text-success-400 whitespace-nowrap">
        {t('Отправлено {date}', { date: formatDate(sentAt) })}
      </span>
      <button onClick={onReset} title={t('Отметить как неотправленное')} className="text-navy-400 hover:text-navy-600 dark:hover:text-navy-200 text-xs">
        ✕
      </button>
    </span>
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
  const [pickedGroupId, setPickedGroupId] = useState(null)
  const isAdmin = isTrainerAdmin(currentTrainer)
  const [pickedTrainerId, setPickedTrainerId] = useState(null)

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

  const trainerPicker = isAdmin && (
    <div className="space-y-1 max-w-xs">
      <label className="field-label">{t('Тренер')}</label>
      <select
        className="field-input"
        value={viewedTrainerId || ''}
        onChange={(e) => {
          setPickedTrainerId(e.target.value)
          setPickedGroupId(null)
        }}
      >
        {trainersWithGroups.map((tr) => (
          <option key={tr.id} value={tr.id}>
            {tr.name}
            {tr.id === currentTrainer?.id ? ` (${t('я')})` : ''}
          </option>
        ))}
      </select>
    </div>
  )

  if (myGroups.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-bold">{t('Рассылка WhatsApp')}</h1>
        {trainerPicker}
        <p className="text-navy-400 dark:text-navy-500">
          {viewedTrainerId === currentTrainer?.id ? t('У вас нет активных групп.') : t('У этого тренера нет активных групп.')}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">{t('Рассылка WhatsApp')}</h1>

      {trainerPicker}

      <div className="flex flex-wrap gap-2">
        {myGroups.map((g) => (
          <button
            key={g.id}
            onClick={() => setPickedGroupId(g.id)}
            className={
              g.id === selectedGroup?.id
                ? 'px-3 py-1.5 rounded-full text-sm font-semibold bg-navy-700 text-white dark:bg-navy-200 dark:text-navy-900'
                : 'px-3 py-1.5 rounded-full text-sm font-semibold bg-navy-100 text-navy-600 hover:bg-navy-200 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700'
            }
          >
            {g.name}
          </button>
        ))}
      </div>

      {interns.length === 0 && (
        <p className="text-navy-400 dark:text-navy-500">{t('В этой группе пока нет стажёров.')}</p>
      )}

      <input
        className="field-input max-w-xs"
        placeholder={t('Поиск по ФИО, email, телефону...')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <section className="space-y-4">
        <h2 className="font-semibold">{t('Стажёрам')}</h2>
        <div className="card space-y-2">
          <label className="field-label">{t('Шаблон сообщения')}</label>
          <textarea
            className="field-input min-h-[100px]"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          />
          <p className="text-xs text-navy-400 dark:text-navy-500">
            {t('Доступные подстановки:')} <code>{'{name}'}</code>, <code>{'{group}'}</code>, <code>{'{title}'}</code>
          </p>
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="text-left text-navy-500 dark:text-navy-400 border-b border-navy-100 dark:border-navy-700">
                <th className="py-2 pr-3">{t('ФИО')}</th>
                <th className="py-2 pr-3">{t('Группа')}</th>
                <th className="py-2 pr-3">{t('Телефон')}</th>
                <th className="py-2 pr-3">{t('Статус')}</th>
                <th className="py-2 pr-3" />
              </tr>
            </thead>
            <tbody>
              {visibleInterns.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-navy-400 dark:text-navy-500">
                    {t('Совпадений не найдено')}
                  </td>
                </tr>
              )}
              {visibleInterns.map((i) => {
                const groupName = groups.find((g) => g.id === i.groupId)?.name ?? '—'
                const text = renderTemplate(template, i, groupName)
                return (
                  <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {i.lastName} {i.firstName}
                    </td>
                    <td className="py-2 pr-3">{groupName}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{i.phone}</td>
                    <td className="py-2 pr-3">
                      <SentBadge
                        sentAt={i.whatsappSentAt}
                        onReset={() => resetSent(i.id, 'whatsappSentAt')}
                        onMark={() => markSent(i.id, 'whatsappSentAt')}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <a
                        href={buildWhatsAppLink(i.phone, text)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-success text-xs px-3 py-1.5"
                      >
                        {t('Написать')}
                      </a>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">{t('Руководителям стажёров')}</h2>
        <div className="card space-y-2">
          <label className="field-label">{t('Шаблон сообщения')}</label>
          <textarea
            className="field-input min-h-[120px]"
            value={managerTemplate}
            onChange={(e) => setManagerTemplate(e.target.value)}
          />
          <p className="text-xs text-navy-400 dark:text-navy-500">
            {t('Доступные подстановки:')} <code>{'{managerName}'}</code>, <code>{'{name}'}</code>, <code>{'{group}'}</code>,{' '}
            <code>{'{startDate}'}</code>, <code>{'{trainerName}'}</code>, <code>{'{trainerPhone}'}</code>,{' '}
            <code>{'{trainerEmail}'}</code>
          </p>
        </div>

        {managerInterns.length === 0 ? (
          <p className="text-navy-400 dark:text-navy-500 text-sm">
            {t('Сбор в эту группу ещё не закрыт — рассылка руководителям станет доступна, когда группа закроется и начнётся обучение.')}
          </p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="text-left text-navy-500 dark:text-navy-400 border-b border-navy-100 dark:border-navy-700">
                  <th className="py-2 pr-3">{t('Руководитель')}</th>
                  <th className="py-2 pr-3">{t('Стажёр')}</th>
                  <th className="py-2 pr-3">{t('Группа')}</th>
                  <th className="py-2 pr-3">{t('Контакты')}</th>
                  <th className="py-2 pr-3">{t('Статус')}</th>
                  <th className="py-2 pr-3" />
                </tr>
              </thead>
              <tbody>
                {visibleManagerInterns.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-navy-400 dark:text-navy-500">
                      {t('Совпадений не найдено')}
                    </td>
                  </tr>
                )}
                {visibleManagerInterns.map((i) => {
                  const group = groups.find((g) => g.id === i.groupId)
                  const trainer = trainers.find((t) => t.id === group?.ownerId) || currentTrainer
                  const text = renderManagerTemplate(managerTemplate, i, group?.name, group?.endDate, trainer)
                  return (
                    <tr key={i.id} className="border-b border-navy-50 dark:border-navy-800 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">{i.managerName}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {i.lastName} {i.firstName}
                      </td>
                      <td className="py-2 pr-3">{group?.name ?? '—'}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{i.managerContact}</td>
                      <td className="py-2 pr-3">
                        <SentBadge
                          sentAt={i.whatsappManagerSentAt}
                          onReset={() => resetSent(i.id, 'whatsappManagerSentAt')}
                          onMark={() => markSent(i.id, 'whatsappManagerSentAt')}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <a
                          href={buildWhatsAppLink(i.managerContact, text)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-success text-xs px-3 py-1.5"
                        >
                          {t('Написать')}
                        </a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
