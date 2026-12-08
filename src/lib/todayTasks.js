import { msg } from '../i18n/msg.js'
import { getInternExamStatus } from './exam'

// «Что сделать сегодня» — список дел тренера по его активным группам.
// Всё считается из уже имеющихся данных (занятия, посещаемость, отметки WhatsApp, экзамен) — новых полей нет.
// Каждое дело: { id, level: 'urgent' | 'today' | 'soon' | 'done', icon, text, params, to, cta, groupName }.
// text/cta — русские шаблоны, в интерфейсе выводятся через t().

const DAY = 86400000
const UNMARKED_LOOKBACK_DAYS = 14
const CLOSING_SOON_DAYS = 3
const NO_LESSONS_GRACE_DAYS = 3

function isoDay(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function daysBetween(fromIso, toIso) {
  return Math.round((new Date(toIso + 'T00:00:00') - new Date(fromIso + 'T00:00:00')) / DAY)
}

export const LEVEL_ORDER = { urgent: 0, today: 1, soon: 2, done: 3 }

export function computeTodayTasks(groups, allInterns, { admin = false, now = new Date() } = {}) {
  const today = isoDay(now)
  const tasks = []
  const push = (task) => tasks.push(task)

  groups
    .filter((g) => !g.archived)
    .forEach((g) => {
      const interns = allInterns.filter((i) => i.groupId === g.id && !i.withdrawn)
      const lessons = (g.lessons || []).filter((l) => l.date)
      const q = `?group=${g.id}`
      const base = { groupName: g.name }

      // ---- Сбор анкет ----
      if (g.isOpen) {
        if (g.endDate) {
          const left = daysBetween(today, g.endDate.slice(0, 10))
          if (left < 0) {
            push({
              ...base,
              id: g.id + '-overdue',
              level: 'urgent',
              icon: '⏰',
              text: msg('Дата закрытия приёма прошла {days} дн. назад, а группа всё ещё принимает анкеты'),
              params: { days: -left },
              to: 'settings',
              cta: msg('Закрыть приём'),
            })
          } else if (left === 0) {
            push({
              ...base,
              id: g.id + '-closing',
              level: 'today',
              icon: '📮',
              text: msg('Сегодня закрывается приём анкет — проверьте список стажёров'),
              params: {},
              to: 'interns' + q,
              cta: msg('Открыть список'),
            })
          } else if (left <= CLOSING_SOON_DAYS) {
            push({
              ...base,
              id: g.id + '-closing',
              level: 'soon',
              icon: '📮',
              text: msg('Через {days} дн. закрывается приём анкет. Сейчас в группе: {n}'),
              params: { days: left, n: interns.length },
              to: 'settings',
              cta: msg('Настройки'),
            })
          }
        }
      }

      // ---- WhatsApp: приглашения стажёрам ----
      const notInvited = interns.filter((i) => !i.whatsappSentAt).length
      if (notInvited > 0) {
        push({
          ...base,
          id: g.id + '-wa',
          level: g.isOpen ? 'soon' : 'today',
          icon: '💬',
          text: msg('Отправьте приглашение в WhatsApp: {n} стажёрам'),
          params: { n: notInvited },
          to: 'whatsapp' + q,
          cta: msg('Написать'),
        })
      }

      if (g.isOpen) return
      const started = Boolean(g.endDate)

      // ---- WhatsApp: письма руководителям (после закрытия сбора) ----
      if (started) {
        const notNotified = interns.filter((i) => !i.whatsappManagerSentAt).length
        if (notNotified > 0) {
          push({
            ...base,
            id: g.id + '-wa-managers',
            level: 'today',
            icon: '👔',
            text: msg('Сообщите руководителям о начале обучения: {n}'),
            params: { n: notNotified },
            to: 'whatsapp' + q + '&audience=managers',
            cta: msg('Написать'),
          })
        }
      }

      // ---- Логины iSpring (заполняет главный логин) ----
      if (admin && started) {
        const noLogin = interns.filter((i) => !i.ispringLogin).length
        if (noLogin > 0) {
          push({
            ...base,
            id: g.id + '-ispring',
            level: 'soon',
            icon: '🔐',
            text: msg('Выдайте логины iSpring: {n} стажёрам'),
            params: { n: noLogin },
            to: 'ispring',
            cta: msg('Открыть'),
          })
        }
      }

      // ---- Занятия ----
      if (lessons.length === 0) {
        const sinceClose = started ? daysBetween(g.endDate.slice(0, 10), today) : 0
        if (sinceClose > NO_LESSONS_GRACE_DAYS) {
          push({
            ...base,
            id: g.id + '-no-lessons',
            level: 'urgent',
            icon: '📅',
            text: msg('Приём закрыт {days} дн. назад, но ни одного дня обучения ещё не добавлено'),
            params: { days: sinceClose },
            to: 'interns' + q,
            cta: msg('Добавить день'),
          })
        }
        return
      }

      const marked = (l) => interns.some((i) => i.attendance?.[l.id])
      const todayLessons = lessons.filter((l) => l.date === today)
      todayLessons.forEach((l) => {
        push({
          ...base,
          id: g.id + '-today-' + l.id,
          level: marked(l) ? 'done' : 'urgent',
          icon: '🎯',
          text: marked(l)
            ? msg('Посещаемость за сегодня отмечена: «{lesson}»')
            : msg('Сегодня занятие «{lesson}» — отметьте посещаемость'),
          params: { lesson: l.name || l.title || '' },
          to: 'interns' + q,
          cta: msg('Отметить'),
        })
      })

      const unmarkedPast = lessons.filter((l) => {
        if (l.date >= today) return false
        if (daysBetween(l.date, today) > UNMARKED_LOOKBACK_DAYS) return false
        return interns.length > 0 && !marked(l)
      })
      if (unmarkedPast.length > 0) {
        push({
          ...base,
          id: g.id + '-unmarked',
          level: 'urgent',
          icon: '✍️',
          text: msg('Не отмечена посещаемость за прошедшие занятия: {n}'),
          params: { n: unmarkedPast.length },
          to: 'interns' + q,
          cta: msg('Отметить'),
        })
      }

      const dates = lessons.map((l) => l.date).sort()
      const last = dates[dates.length - 1]
      const tomorrow = isoDay(new Date(now.getTime() + DAY))
      if (lessons.some((l) => l.date === tomorrow)) {
        push({
          ...base,
          id: g.id + '-tomorrow',
          level: 'soon',
          icon: '🔔',
          text: msg('Завтра занятие — подготовьте материалы'),
          params: {},
          to: 'interns' + q,
          cta: msg('Открыть'),
        })
      }

      // ---- Итоговый экзамен: когда все занятия прошли ----
      if (last < today) {
        const codes = interns.map((i) => getInternExamStatus(i).code)
        const count = (c) => codes.filter((x) => x === c).length
        const ungraded = count('ungraded')
        const failed = count('failed')
        const retakePending = count('retake_pending')
        const retakeFailed = count('retake_failed')
        if (ungraded > 0) {
          push({
            ...base,
            id: g.id + '-exam',
            level: 'today',
            icon: '📝',
            text: msg('Обучение завершено — примите итоговый экзамен: {n} стажёров'),
            params: { n: ungraded },
            to: 'exam' + q,
            cta: msg('К экзамену'),
          })
        }
        if (failed + retakeFailed > 0) {
          push({
            ...base,
            id: g.id + '-exam-decide',
            level: 'today',
            icon: '⚖️',
            text: msg('Примите решение по не сдавшим экзамен: {n}'),
            params: { n: failed + retakeFailed },
            to: 'exam' + q,
            cta: msg('Решить'),
          })
        }
        if (retakePending > 0) {
          push({
            ...base,
            id: g.id + '-retake',
            level: 'today',
            icon: '🔁',
            text: msg('Проведите и оцените пересдачу: {n}'),
            params: { n: retakePending },
            to: 'exam' + q,
            cta: msg('К экзамену'),
          })
        }
        if (interns.length > 0 && ungraded + failed + retakePending + retakeFailed === 0) {
          push({
            ...base,
            id: g.id + '-archive',
            level: 'soon',
            icon: '🗄',
            text: msg('Все стажёры получили итог — группу можно отправить в архив'),
            params: {},
            to: 'exam' + q,
            cta: msg('Открыть'),
          })
        }
      }
    })

  return tasks.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
}
