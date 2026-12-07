import { doc, setDoc } from 'firebase/firestore'
import { getDb, hasFirebaseConfig } from './firebase'

// Входы тренеров в кабинет. Вход запоминается в браузере, поэтому «вход» = открытие кабинета;
// чтобы не плодить записи, один и тот же тренер в одном браузере отмечается не чаще раза в VISIT_GAP_MS.
// Пишется в журнал (app/log_*) записью kind: 'visit' и в app/presence — время последнего входа по тренерам.
export const PRESENCE_DOC = 'presence'
const VISIT_GAP_MS = 30 * 60 * 1000
const LAST_VISIT_KEY = 'ap-last-visit'

export function recordVisit(trainer, logPrefix, { force = false } = {}) {
  if (!hasFirebaseConfig || !trainer?.id) return
  const now = new Date()
  let marks = {}
  try {
    marks = JSON.parse(localStorage.getItem(LAST_VISIT_KEY) || '{}') || {}
  } catch {
    marks = {}
  }
  const last = marks[trainer.id] ? new Date(marks[trainer.id]) : null
  if (!force && last && now - last < VISIT_GAP_MS) return
  marks[trainer.id] = now.toISOString()
  try {
    localStorage.setItem(LAST_VISIT_KEY, JSON.stringify(marks))
  } catch {
    /* браузер без localStorage — просто запишем вход */
  }

  const db = getDb()
  const id = logPrefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  const at = now.toISOString()
  setDoc(doc(db, 'app', id), {
    id,
    at,
    kind: 'visit',
    trainerId: trainer.id,
    trainerName: trainer.name || '',
    trainerLogin: trainer.login || '',
    label: '',
    undoOf: null,
    changes: [],
  }).catch((err) => console.error('Visit log write failed', err))
  setDoc(doc(db, 'app', PRESENCE_DOC), { [trainer.id]: at }, { merge: true }).catch((err) =>
    console.error('Presence write failed', err),
  )
}
