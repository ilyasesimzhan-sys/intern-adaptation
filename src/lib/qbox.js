import * as XLSX from 'xlsx'
import { formatDate } from './date'

// Доступ в базу знаний Qbox. Логин и пароль вносит тренер, который ведёт группу,
// затем отмечает «Доступ передан» — эта отметка и есть контроль для главного тренера.
// Анкетные данные для учётных записей — ФИО, подразделение, должность, город (без почты: она совпадает с логином iSpring).

// Доступ нужен группам, у которых началось обучение (сбор анкет закрыт), и только действующим стажёрам.
export function qboxGroupStarted(group) {
  return !group.archived && !group.isOpen && !!group.endDate
}

export function qboxInternsOf(group, interns) {
  return interns
    .filter((i) => i.groupId === group.id && !i.withdrawn)
    .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'))
}

export const qboxGranted = (intern) => !!intern.qboxGrantedAt

// Сводка по тренерам: сколько стажёров в начавшихся группах и скольким передан доступ.
export function qboxByTrainer(groups, interns, trainers) {
  const rows = new Map()
  groups.filter(qboxGroupStarted).forEach((g) => {
    const list = qboxInternsOf(g, interns)
    const row = rows.get(g.ownerId) || { trainer: trainers.find((t) => t.id === g.ownerId), groups: 0, total: 0, done: 0 }
    row.groups += 1
    row.total += list.length
    row.done += list.filter(qboxGranted).length
    rows.set(g.ownerId, row)
  })
  return [...rows.values()]
    .filter((r) => r.trainer)
    .sort((a, b) => a.done / (a.total || 1) - b.done / (b.total || 1) || b.total - a.total)
}

// Текст для Excel-отчётов: дата передачи доступа или «Нет».
export function qboxStatusText(intern) {
  return intern.qboxGrantedAt ? `Да, ${formatDate(intern.qboxGrantedAt)}` : 'Нет'
}

export function downloadQboxReport(group, interns, trainerName = '') {
  const rows = interns.map((i, idx) => ({
    '№': idx + 1,
    Тренер: trainerName,
    Фамилия: i.lastName,
    Имя: i.firstName,
    Подразделение: i.department,
    Должность: i.position,
    'Город/район': i.city,
    'Логин Qbox': i.qboxLogin || '',
    'Пароль Qbox': i.qboxPassword || '',
    'Доступ передан': i.qboxGrantedAt ? formatDate(i.qboxGrantedAt) : 'Нет',
  }))

  const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{}])
  sheet['!cols'] = [5, 22, 16, 14, 14, 26, 18, 18, 16, 15].map((wch) => ({ wch }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Qbox')

  const safeName = group.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
  XLSX.writeFile(workbook, `Логины Qbox — ${safeName}.xlsx`)
}
