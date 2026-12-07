import * as XLSX from 'xlsx'

export const ISPRING_URL = 'https://ispringonline.telecom.kz/'

// Выгрузка данных для создания логинов iSpring: анкетные данные стажёров группы + пустые/заполненные логин и пароль.
// Сверху файла — кликабельная ссылка на сайт iSpring, под ней через пустую строку — таблица.
export function downloadIspringReport(group, interns, trainerName = '') {
  const rows = interns.map((i, idx) => ({
    '№': idx + 1,
    Тренер: trainerName,
    Фамилия: i.lastName,
    Имя: i.firstName,
    'Электронная почта': i.email,
    Подразделение: i.department,
    Должность: i.position,
    'Город/район': i.city,
    'Логин iSpring': i.ispringLogin || '',
    'Пароль iSpring': i.ispringPassword || '',
  }))

  const sheet = XLSX.utils.aoa_to_sheet([['Сайт iSpring:', ISPRING_URL], []])
  sheet.B1.l = { Target: ISPRING_URL, Tooltip: 'Открыть сайт iSpring' }
  XLSX.utils.sheet_add_json(sheet, rows, { origin: 'A3' })
  sheet['!cols'] = [{ wch: 14 }, { wch: 30 }]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'iSpring')

  const safeName = group.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
  XLSX.writeFile(workbook, `Логины iSpring — ${safeName}.xlsx`)
}
