// Порядок групп «по свежести»: сверху самые новые по дате старта обучения (endDate — день закрытия сбора,
// с него начинается АП), то есть сначала формирующиеся и идущие сейчас группы. Дата создания записи не годится:
// при делении группы вторая половина создаётся позже и уезжала бы наверх. Архивные — всегда в конце.
// Группы с одинаковой датой — по названию («АП от 01.12.2026» перед «АП от 01.12.2026 (2)»).
function startKey(g) {
  return g.endDate || (g.createdAt || '').slice(0, 10) || ''
}

export function compareGroupsFresh(a, b) {
  if (!!a.archived !== !!b.archived) return a.archived ? 1 : -1
  const byStart = startKey(b).localeCompare(startKey(a))
  if (byStart !== 0) return byStart
  return (a.name || '').localeCompare(b.name || '', 'ru', { numeric: true })
}
