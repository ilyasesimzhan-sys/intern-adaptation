import * as XLSX from 'xlsx'
import { getInternExamStatus, getActiveAnswers, isExamGraded, examPercent } from './exam'
import { trainingPeriod } from './date'
import { REGIONS, DEPARTMENTS } from './constants'

// Отчёт «Регионы и подразделения»: сколько стажёров на сегодня прошли обучение —
// всего, по региональным дирекциям, по подразделениям, на пересечении — и список по каждому стажёру.

const NO_VALUE = 'Не указан'

// Итог: сдал экзамен / не прошёл / ещё обучается / отказался.
// «Ещё обучается» — только в действующих группах: в архивной группе обучение уже закончено.
export function internOutcome(intern, group) {
  if (intern.withdrawn) return 'withdrawn'
  const code = getInternExamStatus(intern).code
  if (code === 'passed') return 'passed'
  if ((code === 'ungraded' || code === 'retake_pending') && !group?.archived) return 'progress'
  return 'failed'
}

const OUTCOME_LABELS = {
  passed: 'Прошёл обучение',
  failed: 'Не прошёл обучение',
  progress: 'Ещё обучается',
  withdrawn: 'Отказался от обучения',
}

const cityName = (i) => (i.city || '').trim().replace(/\s+/g, ' ')

const regionLabel = (code) => REGIONS.find((r) => r.value === code)?.label || code || NO_VALUE

// Итог каждого стажёра считается один раз в buildRegionDeptReport.
let outcomeOf = (i) => internOutcome(i)

function count(list) {
  const c = { total: list.length, passed: 0, failed: 0, progress: 0, withdrawn: 0 }
  list.forEach((i) => {
    c[outcomeOf(i)] += 1
  })
  return c
}

const share = (part, total) => (total ? part / total : 0)

// Строка разбивки: количество и проценты по одной категории (региону или подразделению).
function breakdownRow(nameKey, name, list, all) {
  const c = count(list)
  return {
    [nameKey]: name,
    'Всего стажёров': c.total,
    'Доля от всех стажёров, %': share(c.total, all.total),
    'Прошли обучение': c.passed,
    'Прошли из этой категории, %': share(c.passed, c.total),
    'Доля от всех прошедших, %': share(c.passed, all.passed),
    'Не прошли': c.failed,
    'Ещё обучаются': c.progress,
    'Отказались': c.withdrawn,
  }
}

function totalRow(nameKey, all) {
  return {
    [nameKey]: 'ИТОГО',
    'Всего стажёров': all.total,
    'Доля от всех стажёров, %': all.total ? 1 : 0,
    'Прошли обучение': all.passed,
    'Прошли из этой категории, %': share(all.passed, all.total),
    'Доля от всех прошедших, %': all.passed ? 1 : 0,
    'Не прошли': all.failed,
    'Ещё обучаются': all.progress,
    'Отказались': all.withdrawn,
  }
}

// Ширина колонок по содержимому и формат «%» для колонок, чьё название заканчивается на «%».
function styleSheet(sheet, rows) {
  if (!rows.length) return sheet
  const headers = Object.keys(rows[0])
  sheet['!cols'] = headers.map((h) => ({
    wch: Math.min(45, Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2),
  }))
  headers.forEach((h, c) => {
    if (!h.endsWith('%')) return
    for (let r = 1; r <= rows.length; r++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })]
      if (cell && typeof cell.v === 'number') cell.z = '0%'
    }
  })
  sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: headers.length - 1 } }) }
  return sheet
}

function jsonSheet(rows) {
  return styleSheet(XLSX.utils.json_to_sheet(rows.length ? rows : [{}]), rows)
}

export function buildRegionDeptReport(groups, interns, trainers, { periodText = 'Всё время', scopeText = 'Все тренеры' } = {}) {
  const groupIds = new Set(groups.map((g) => g.id))
  const people = interns.filter((i) => groupIds.has(i.groupId))
  const groupById = new Map(groups.map((g) => [g.id, g]))
  const outcomes = new Map(people.map((i) => [i, internOutcome(i, groupById.get(i.groupId))]))
  outcomeOf = (i) => outcomes.get(i)
  const trainerName = (id) => trainers.find((t) => t.id === id)?.name || ''
  const all = count(people)
  const today = new Date().toLocaleDateString('ru-RU')

  // Регионы: все дирекции по порядку, «Не указан» — только если такие есть.
  const regionCodes = [...REGIONS.map((r) => r.value), ''].filter((code) => code || people.some((i) => !i.region))
  const regionRows = regionCodes.map((code) =>
    breakdownRow('Регион', regionLabel(code), people.filter((i) => (i.region || '') === code), all),
  )

  const deptList = [...DEPARTMENTS]
  people.forEach((i) => {
    if (i.department && !deptList.includes(i.department)) deptList.push(i.department)
  })
  if (people.some((i) => !i.department)) deptList.push('')
  const deptRows = deptList.map((d) =>
    breakdownRow('Подразделение', d || NO_VALUE, people.filter((i) => (i.department || '') === d), all),
  )

  // Города/районы — внутри своего региона, регионы в обычном порядке (АРДТ, ЦРДТ, …).
  // Одинаковые названия с разным регистром или лишними пробелами считаются одним городом.
  const cityKey = (i) => cityName(i).toLowerCase()
  const cityRows = []
  regionCodes.forEach((code) => {
    const inRegion = people.filter((i) => (i.region || '') === code)
    if (!inRegion.length) return
    const regionCount = count(inRegion)
    const names = new Map()
    inRegion.forEach((i) => {
      const k = cityKey(i)
      if (!names.has(k)) names.set(k, cityName(i) || NO_VALUE)
    })
    const keys = [...names.keys()].sort((a, b) => (a === '') - (b === '') || names.get(a).localeCompare(names.get(b), 'ru'))
    keys.forEach((k) => {
      const list = inRegion.filter((i) => cityKey(i) === k)
      const row = breakdownRow('Город/район', names.get(k), list, all)
      cityRows.push({ Регион: regionLabel(code), ...row, 'Доля в регионе, %': share(list.length, regionCount.total) })
    })
    cityRows.push({
      Регион: regionLabel(code),
      ...breakdownRow('Город/район', 'Итого по региону', inRegion, all),
      'Доля в регионе, %': 1,
    })
  })
  cityRows.push({ Регион: 'ИТОГО', ...totalRow('Город/район', all), 'Город/район': '', 'Доля в регионе, %': '' })
  // Доля в регионе — рядом с долей от всех стажёров.
  const cityOrder = ['Регион', 'Город/район', 'Всего стажёров', 'Доля от всех стажёров, %', 'Доля в регионе, %']
  const cityTable = cityRows.map((r) => {
    const o = {}
    cityOrder.forEach((k) => (o[k] = r[k]))
    Object.keys(r).forEach((k) => { if (!(k in o)) o[k] = r[k] })
    return o
  })

  // Пересечение: регион × подразделение — сколько стажёров и сколько из них прошли.
  const crossRows = regionCodes.map((code) => {
    const inRegion = people.filter((i) => (i.region || '') === code)
    const row = { Регион: regionLabel(code) }
    deptList.forEach((d) => {
      const list = inRegion.filter((i) => (i.department || '') === d)
      row[`${d || NO_VALUE}: всего`] = list.length
      row[`${d || NO_VALUE}: прошли`] = list.filter((i) => outcomeOf(i) === 'passed').length
    })
    row['Всего'] = inRegion.length
    row['Прошли'] = inRegion.filter((i) => outcomeOf(i) === 'passed').length
    return row
  })

  const sorted = [...people].sort(
    (a, b) =>
      regionCodes.indexOf(a.region || '') - regionCodes.indexOf(b.region || '') ||
      cityName(a).localeCompare(cityName(b), 'ru') ||
      (a.department || '').localeCompare(b.department || '', 'ru') ||
      `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'ru'),
  )
  const personRows = sorted.map((i, idx) => {
    const g = groupById.get(i.groupId)
    const answers = getActiveAnswers(i)
    return {
      '№': idx + 1,
      Фамилия: i.lastName || '',
      Имя: i.firstName || '',
      Регион: regionLabel(i.region),
      'Город/район': cityName(i) || NO_VALUE,
      Подразделение: i.department || NO_VALUE,
      Должность: i.position || '',
      Группа: g?.name || '',
      'Бизнес-тренер': trainerName(g?.ownerId),
      'Период обучения': trainingPeriod(g?.lessons),
      Итог: OUTCOME_LABELS[outcomeOf(i)],
      'Результат экзамена, %': !i.withdrawn && isExamGraded(answers) ? examPercent(answers) / 100 : '',
    }
  })

  const summary = [
    ['Отчёт: стажёры по регионам и подразделениям'],
    ['Данные на', today],
    ['Тренер', scopeText],
    ['Период обучения', periodText],
    ['Групп в отчёте', groups.length],
    [],
    ['Показатель', 'Количество', '% от всех стажёров'],
    ['Всего стажёров', all.total, all.total ? 1 : 0],
    ['Прошли обучение (сдали экзамен)', all.passed, share(all.passed, all.total)],
    ['Не прошли (не сдали экзамен, группа завершена)', all.failed, share(all.failed, all.total)],
    ['Ещё обучаются', all.progress, share(all.progress, all.total)],
    ['Отказались от обучения', all.withdrawn, share(all.withdrawn, all.total)],
    [],
    ['Как читать отчёт'],
    ['«Доля от всех стажёров, %» — какая часть всех стажёров приходится на регион или подразделение.'],
    ['«Прошли из этой категории, %» — какая часть стажёров этого региона или подразделения сдала экзамен.'],
    ['«По городам и районам» — города сгруппированы по регионам: включите фильтр в колонке «Регион», чтобы увидеть города одного региона.'],
    ['«Доля в регионе, %» — какая часть стажёров региона приходится на город или район.'],
    ['«Прошли обучение» — сдали итоговый экзамен. «Ещё обучаются» — группа ещё идёт или экзамен не проверен.'],
    ['«Доля от всех прошедших, %» — какая часть всех прошедших обучение приходится на регион или подразделение.'],
  ]
  const summarySheet = XLSX.utils.aoa_to_sheet(summary)
  summarySheet['!cols'] = [{ wch: 48 }, { wch: 22 }, { wch: 20 }]
  for (let r = 7; r <= 11; r++) {
    const cell = summarySheet[XLSX.utils.encode_cell({ r, c: 2 })]
    if (cell) cell.z = '0%'
  }

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Итоги')
  XLSX.utils.book_append_sheet(workbook, jsonSheet([...regionRows, totalRow('Регион', all)]), 'По регионам')
  XLSX.utils.book_append_sheet(workbook, jsonSheet(cityTable), 'По городам и районам')
  XLSX.utils.book_append_sheet(workbook, jsonSheet([...deptRows, totalRow('Подразделение', all)]), 'По подразделениям')
  XLSX.utils.book_append_sheet(workbook, jsonSheet(crossRows), 'Регион × подразделение')
  XLSX.utils.book_append_sheet(workbook, jsonSheet(personRows), 'Стажёры')
  return workbook
}

export function downloadRegionDeptReport(groups, interns, trainers, info) {
  const today = new Date().toLocaleDateString('ru-RU')
  const name = `Регионы и подразделения — ${info?.title || 'все тренеры'} — ${today}`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 120)
  XLSX.writeFile(buildRegionDeptReport(groups, interns, trainers, info), `${name}.xlsx`)
}
