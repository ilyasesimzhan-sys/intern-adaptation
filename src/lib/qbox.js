import * as XLSX from 'xlsx'
import { formatDate } from './date'
import { msg } from '../i18n/msg.js'

// Доступ в базу знаний Qbox (qbox.telecom.kz).
// Вход в Qbox — это СДН стажёра (логин и пароль выдаёт руководитель при приёме на работу).
// Порядок: 1) у стажёра есть СДН (из анкеты руководителя или вносит тренер);
// 2) тренер группы отправляет заявку; 3) ответственный за Qbox выдаёт доступ в самом Qbox
// и отмечает здесь «Доступ выдан». Пароли на сайте не хранятся.
export const QBOX_URL = 'https://qbox.telecom.kz/apps/#/'

// Доступ нужен группам, у которых началось обучение (сбор анкет закрыт), и только действующим стажёрам.
export function qboxGroupStarted(group) {
  return !group.archived && !group.isOpen && !!group.endDate
}

export function qboxInternsOf(group, interns) {
  return interns
    .filter((i) => i.groupId === group.id && !i.withdrawn)
    .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
}

// СДН стажёра. До перехода на СДН тренеры вносили «логин Qbox» — это тот же логин, поэтому берём его, если СДН не заполнен.
export function qboxSdn(intern) {
  return String(intern.sdn ?? intern.qboxLogin ?? '').trim()
}

export const qboxGranted = (intern) => !!intern.qboxGrantedAt

// Этап стажёра: nosdn → ready (СДН есть, заявка не отправлена) → requested (ждёт выдачи) → granted.
export function qboxStage(intern) {
  if (intern.qboxGrantedAt) return 'granted'
  if (!qboxSdn(intern)) return 'nosdn'
  if (intern.qboxRequestedAt) return 'requested'
  return 'ready'
}

export const QBOX_STAGE_LABEL = {
  nosdn: msg('Нет СДН'),
  ready: msg('Заявка не отправлена'),
  requested: msg('Ждёт выдачи'),
  granted: msg('Доступ выдан'),
}

function countStages(list) {
  const c = { total: list.length, nosdn: 0, ready: 0, requested: 0, granted: 0 }
  list.forEach((i) => (c[qboxStage(i)] += 1))
  return c
}

export function qboxCounts(groups, interns) {
  return countStages(groups.filter(qboxGroupStarted).flatMap((g) => qboxInternsOf(g, interns)))
}

// Сводка по тренерам для главного тренера: на каком этапе стажёры начавшихся групп.
export function qboxByTrainer(groups, interns, trainers) {
  const rows = new Map()
  groups.filter(qboxGroupStarted).forEach((g) => {
    const row = rows.get(g.ownerId) || { trainer: trainers.find((t) => t.id === g.ownerId), groups: 0, list: [] }
    row.groups += 1
    row.list.push(...qboxInternsOf(g, interns))
    rows.set(g.ownerId, row)
  })
  return [...rows.values()]
    .filter((r) => r.trainer)
    .map((r) => ({ trainer: r.trainer, groups: r.groups, ...countStages(r.list), done: r.list.filter(qboxGranted).length }))
    .sort((a, b) => a.done / (a.total || 1) - b.done / (b.total || 1) || b.total - a.total)
}

// Очередь для ответственного за Qbox: заявки, по которым доступ ещё не выдан (старые сверху).
export function qboxQueue(groups, interns) {
  const started = new Map(groups.filter(qboxGroupStarted).map((g) => [g.id, g]))
  return interns
    .filter((i) => started.has(i.groupId) && !i.withdrawn && qboxStage(i) === 'requested')
    .sort((a, b) => (a.qboxRequestedAt || '').localeCompare(b.qboxRequestedAt || '') || `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
}

export function qboxGrantedList(groups, interns) {
  const started = new Set(groups.filter(qboxGroupStarted).map((g) => g.id))
  return interns
    .filter((i) => started.has(i.groupId) && !i.withdrawn && qboxGranted(i))
    .sort((a, b) => (b.qboxGrantedAt || '').localeCompare(a.qboxGrantedAt || ''))
}

// Текст для Excel-отчётов.
export function qboxStatusText(intern) {
  const stage = qboxStage(intern)
  if (stage === 'granted') return `Выдан, ${formatDate(intern.qboxGrantedAt)}`
  if (stage === 'requested') return `Ждёт выдачи (заявка ${formatDate(intern.qboxRequestedAt)})`
  if (stage === 'ready') return 'Заявка не отправлена'
  return 'Нет СДН'
}

// Напоминания тренеру на «Обзоре»: у кого нет СДН и по кому не отправлена заявка.
export function computeQboxReminders(groups, interns) {
  const out = []
  groups.filter(qboxGroupStarted).forEach((g) => {
    const c = countStages(qboxInternsOf(g, interns))
    if (c.nosdn > 0) {
      out.push({
        id: `${g.id}-qbox-nosdn`,
        groupId: g.id,
        text: msg('«{name}» — у {n} стажёров не указан СДН для доступа в Qbox. Уточните у руководителей и внесите в разделе «Доступ Qbox».'),
        params: { name: g.name, n: c.nosdn },
      })
    }
    if (c.ready > 0) {
      out.push({
        id: `${g.id}-qbox-ready`,
        groupId: g.id,
        text: msg('«{name}» — по {n} стажёрам не отправлена заявка на доступ в Qbox.'),
        params: { name: g.name, n: c.ready },
      })
    }
  })
  return out
}

// Excel: список стажёров с СДН и этапом доступа — по группе тренера или очередь заявок.
export function downloadQboxList(interns, { groups = [], trainers = [], fileName }) {
  const groupOf = (i) => groups.find((g) => g.id === i.groupId)
  const rows = interns.map((i, idx) => {
    const g = groupOf(i)
    return {
      '№': idx + 1,
      Группа: g?.name || '',
      Тренер: trainers.find((t) => t.id === g?.ownerId)?.name || '',
      Фамилия: i.lastName,
      Имя: i.firstName,
      СДН: qboxSdn(i),
      Подразделение: i.department,
      Должность: i.position,
      'Город/район': i.city,
      Руководитель: [i.managerName, i.managerContact].filter(Boolean).join(', '),
      'Заявка отправлена': i.qboxRequestedAt ? formatDate(i.qboxRequestedAt) : '',
      'Доступ выдан': i.qboxGrantedAt ? formatDate(i.qboxGrantedAt) : 'Нет',
    }
  })
  const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{}])
  sheet['!cols'] = [5, 24, 22, 16, 14, 14, 14, 26, 18, 30, 12, 12].map((wch) => ({ wch }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Qbox')
  XLSX.writeFile(workbook, `${fileName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 100)}.xlsx`)
}

// Перед итоговым экзаменом: если доступа в Qbox нет, тренер обязан указать причину.
export const qboxNeedsReason = (intern) => !qboxGranted(intern) && !String(intern.qboxMissingReason || '').trim()

export const QBOX_REASON_PRESETS = [
  msg('Руководитель не выдал СДН'),
  msg('СДН выдан, но доступ в Qbox ещё не открыт'),
  msg('Стажёр отсутствовал (больничный/отпуск), СДН не оформлен'),
]
