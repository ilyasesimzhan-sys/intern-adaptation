// Приведение ФИО к обычному написанию: «ИВАНОВ», «иванов» → «Иванов».
// Заглавной остаётся только первая буква каждого слова (и части после дефиса), остальные — строчные.

// Поля анкеты с ФИО.
export const NAME_FIELDS = ['lastName', 'firstName', 'managerName']

// Частицы отчеств, которые пишутся со строчной буквы, если стоят отдельным словом: «Мамедов Али оглы».
const LOWERCASE_PARTICLES = new Set(['оглы', 'оғлы', 'оглу', 'кызы', 'қызы', 'гызы', 'углы', 'угли', 'уулу', 'улы', 'ұлы'])

function capitalize(part) {
  return part ? part.charAt(0).toUpperCase() + part.slice(1) : part
}

export function properName(value) {
  const words = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .split(' ')
  return words
    .map((word, n) => (n > 0 && LOWERCASE_PARTICLES.has(word) ? word : word.split('-').map(capitalize).join('-')))
    .join(' ')
}

// Возвращает ту же запись, но с исправленным написанием ФИО (только те поля, что в записи есть).
export function withProperNames(record) {
  const fixed = { ...record }
  for (const key of NAME_FIELDS) {
    if (typeof fixed[key] === 'string') fixed[key] = properName(fixed[key])
  }
  return fixed
}
