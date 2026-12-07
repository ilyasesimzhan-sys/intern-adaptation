import { useEffect, useState } from 'react'
import { collection, doc, documentId, limit, onSnapshot, orderBy, query, setDoc, where } from 'firebase/firestore'
import { useStore, LOG_PREFIX } from '../store/StoreContext.jsx'
import { getDb, hasFirebaseConfig } from '../lib/firebase'
import { isTrainerAdmin } from '../lib/roles'
import { formatDate } from '../lib/date'
import {
  applyCorrections,
  changedSince,
  correctableFields,
  describeChange,
  describeEntry,
  entityName,
  revertEntry,
} from '../lib/journal'
import { msg, useI18n } from '../i18n/I18nContext.jsx'

const PAGE = 50

// Вид записи — для цветного значка в ленте.
const KINDS = {
  visit: { icon: '🔑', label: msg('Вход в кабинет'), cls: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400' },
  add: { icon: '➕', label: msg('Добавление'), cls: 'bg-success-50 text-success-600 dark:bg-success-500/20 dark:text-success-400' },
  remove: { icon: '🗑', label: msg('Удаление'), cls: 'bg-danger-50 text-danger-500 dark:bg-danger-500/20 dark:text-danger-400' },
  undo: { icon: '↩', label: msg('Отмена действия'), cls: 'bg-warning-50 text-warning-600 dark:bg-warning-500/20 dark:text-warning-500' },
  edit: { icon: '✏️', label: msg('Изменение'), cls: 'bg-violet-50 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400' },
}

function entryKind(e) {
  if (e.kind === 'visit') return 'visit'
  if (e.undoOf) return 'undo'
  const changes = e.changes || []
  if (changes.some((c) => !c.before)) return 'add'
  if (changes.some((c) => !c.after)) return 'remove'
  return 'edit'
}

// Лента действий одного логина (trainerId = null — действия без входа, т.е. анкеты руководителей).
// Записи грузятся только когда лента раскрыта: запрос по trainerId, новые сверху (id записи растёт со временем).
// Отменять и исправлять действия может только главный тренер.
export default function TrainerJournal({ trainerId }) {
  const { t, formatDateTime } = useI18n()
  const { data, update, currentTrainer, requestArchive } = useStore()
  const admin = isTrainerAdmin(currentTrainer)
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [openId, setOpenId] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const [correcting, setCorrecting] = useState(null)
  const [savedId, setSavedId] = useState(null)

  // Записи могут касаться стажёров архивных групп — для отмены и исправления нужны все данные.
  useEffect(() => {
    if (admin) requestArchive()
  }, [admin, requestArchive])

  useEffect(() => {
    if (!hasFirebaseConfig || !admin) return
    const q = query(
      collection(getDb(), 'app'),
      where('trainerId', '==', trainerId),
      orderBy(documentId(), 'desc'),
      limit(shown + 1),
    )
    return onSnapshot(
      q,
      (snap) => setEntries(snap.docs.map((d) => d.data()).filter((e) => e.id?.startsWith(LOG_PREFIX))),
      (err) => {
        console.error('Journal load failed', err)
        setError(msg('Не удалось загрузить журнал.'))
      },
    )
  }, [admin, trainerId, shown])

  function askUndo(entry) {
    setCorrecting(null)
    setConfirming({ id: entry.id, conflicts: changedSince(entry, data) })
  }

  function undo(entry) {
    setConfirming(null)
    update((prev) => revertEntry(prev, entry), {
      label: `Отмена действия: ${describeEntry(entry, data.groups)}`,
      undoOf: entry.id,
    })
    setDoc(
      doc(getDb(), 'app', entry.id),
      { undoneAt: new Date().toISOString(), undoneBy: currentTrainer.name },
      { merge: true },
    ).catch((err) => console.error('Journal undo mark failed', err))
  }

  function startCorrection(entry) {
    const fields = correctableFields(entry, data, t)
    setConfirming(null)
    setSavedId(null)
    setCorrecting({ id: entry.id, fields, values: Object.fromEntries(fields.map((f) => [f.key, f.currentValue])) })
  }

  function saveCorrection() {
    const edits = correcting.fields
      .map((f) => {
        const raw = correcting.values[f.key] ?? ''
        const value = f.type === 'text' ? raw.trim() : raw
        return value === f.currentValue ? null : { ...f, value }
      })
      .filter(Boolean)
    if (edits.length > 0) {
      // Подпись для журнала сохраняется на русском — берём русские названия тех же полей.
      const entry = entries.find((x) => x.id === correcting.id)
      const ruFields = new Map(correctableFields(entry, data).map((f) => [f.key, f]))
      const byEntity = {}
      edits.forEach((e) => {
        const f = ruFields.get(e.key) || e
        byEntity[f.entity] = [...(byEntity[f.entity] || []), f.label]
      })
      const what = Object.entries(byEntity)
        .map(([entity, labels]) => `${entity} — ${labels.join(', ')}`)
        .join('; ')
      update((prev) => applyCorrections(prev, edits), { label: `Корректировка: ${what}` })
    }
    setSavedId(correcting.id)
    setCorrecting(null)
  }

  function showValue(f, value) {
    if (value === null) return null
    if (!value) return '—'
    return f.type === 'date' ? formatDate(value) : value
  }

  if (error) return <p className="text-sm text-danger-500">{t(error)}</p>
  if (!entries) return <p className="text-sm text-navy-400 dark:text-navy-500">{t('Загрузка журнала...')}</p>
  if (entries.length === 0) {
    return <p className="text-sm text-navy-400 dark:text-navy-500">{t('Действий пока нет.')}</p>
  }

  const visible = entries.slice(0, shown)
  let lastDay = null

  return (
    <div className="space-y-1">
      {visible.map((e) => {
        const day = (e.at || '').slice(0, 10)
        const dayHeader = day !== lastDay
        lastDay = day
        const kind = KINDS[entryKind(e)]
        const isVisit = e.kind === 'visit'
        const isOpen = openId === e.id
        const canCorrect = !isVisit && correcting?.id !== e.id && correctableFields(e, data).length > 0
        const canUndo = !isVisit && !e.undoneAt && confirming?.id !== e.id && (e.changes || []).length > 0
        return (
          <div key={e.id}>
            {dayHeader && (
              <div className="sticky top-0 z-[1] pt-3 pb-1 text-xs font-bold uppercase tracking-wide text-navy-400 dark:text-navy-500 bg-white/90 dark:bg-navy-900/90 backdrop-blur-sm">
                📅 {formatDate(day)}
              </div>
            )}
            <div
              className={
                'flex gap-3 rounded-xl px-3 py-2 transition-colors ' +
                (isVisit ? 'bg-sky-50/50 dark:bg-sky-500/5' : 'hover:bg-navy-50 dark:hover:bg-navy-800/60') +
                (e.undoneAt ? ' opacity-60' : '')
              }
            >
              <span className={'w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm ' + kind.cls} title={t(kind.label)}>
                {kind.icon}
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-navy-400 dark:text-navy-500">
                      {formatDateTime(e.at, { seconds: true })}
                      {trainerId === null && e.trainerName ? ` · ${e.trainerName}` : ''}
                    </div>
                    <div className={'break-words ' + (isVisit ? 'text-sm text-sky-700 dark:text-sky-300' : 'font-medium')}>
                      {isVisit ? t('Вошёл(ла) в кабинет') : describeEntry(e, data.groups, t)}
                    </div>
                    {e.undoneAt && (
                      <div className="text-xs text-warning-600 dark:text-warning-500 mt-0.5">
                        {t('Отменено {date}', { date: formatDateTime(e.undoneAt, { seconds: true }) })}
                        {e.undoneBy ? ` · ${e.undoneBy}` : ''}
                      </div>
                    )}
                  </div>
                  {!isVisit && (
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button onClick={() => setOpenId(isOpen ? null : e.id)} className="btn-secondary text-xs px-2.5 py-1">
                        {isOpen ? t('Скрыть') : t('Подробнее')}
                      </button>
                      {admin && canCorrect && (
                        <button onClick={() => startCorrection(e)} className="btn-secondary text-xs px-2.5 py-1">
                          {t('✏️ Исправить')}
                        </button>
                      )}
                      {admin && canUndo && (
                        <button onClick={() => askUndo(e)} className="btn-secondary text-xs px-2.5 py-1">
                          {t('↩ Отменить')}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isOpen && (
                  <ul className="text-sm list-disc pl-5 text-navy-600 dark:text-navy-300 space-y-0.5 animate-fadein">
                    {(e.changes || []).map((c) => (
                      <li key={`${c.coll}/${c.id}`}>{describeChange(c, data.groups, t)}</li>
                    ))}
                  </ul>
                )}

                {savedId === e.id && (
                  <p className="text-sm text-success-600 dark:text-success-400">{t('Исправления сохранены и записаны в журнал.')}</p>
                )}

                {correcting?.id === e.id && (
                  <div className="rounded-lg border border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 p-3 space-y-3 text-sm animate-fadein">
                    <p className="font-semibold">{t('Исправьте нужные поля. Сейчас в полях — текущие значения на сайте.')}</p>
                    {correcting.fields.map((f) => {
                      const set = (value) => setCorrecting((c) => ({ ...c, values: { ...c.values, [f.key]: value } }))
                      const value = correcting.values[f.key] ?? ''
                      return (
                        <label key={f.key} className="block space-y-1">
                          <span className="font-medium">
                            {f.entity[0].toUpperCase() + f.entity.slice(1)}: {f.label}
                          </span>
                          {f.type === 'textarea' ? (
                            <textarea className="field-input" rows={2} value={value} onChange={(ev) => set(ev.target.value)} />
                          ) : (
                            <input type={f.type} className="field-input" value={value} onChange={(ev) => set(ev.target.value)} />
                          )}
                          <span className="block text-xs text-navy-400 dark:text-navy-500">
                            {f.beforeValue !== null && (
                              <>
                                {t('Было до действия:')} {showValue(f, f.beforeValue)} ·{' '}
                              </>
                            )}
                            {t('Внесено в этом действии:')} {showValue(f, f.trainerValue)}
                          </span>
                        </label>
                      )
                    })}
                    <div className="flex gap-2">
                      <button onClick={saveCorrection} className="btn-primary text-sm">
                        {t('Сохранить')}
                      </button>
                      <button onClick={() => setCorrecting(null)} className="btn-secondary text-sm">
                        {t('Отмена')}
                      </button>
                    </div>
                  </div>
                )}

                {confirming?.id === e.id && (
                  <div className="rounded-lg border border-warning-500/30 bg-warning-50 dark:bg-warning-500/10 p-3 space-y-2 text-sm animate-fadein">
                    <p className="font-semibold">{t('Отменить это действие? Затронутые записи вернутся в состояние до него.')}</p>
                    {confirming.conflicts.length > 0 && (
                      <div className="text-warning-600 dark:text-warning-500">
                        {t('После этого действия эти записи уже меняли ещё раз — более поздние правки по ним тоже пропадут:')}
                        <ul className="list-disc pl-5 mt-1">
                          {confirming.conflicts.map((c) => (
                            <li key={`${c.coll}/${c.id}`}>{entityName(c, t)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button onClick={() => undo(e)} className="btn-primary text-sm">
                        {t('Да, отменить')}
                      </button>
                      <button onClick={() => setConfirming(null)} className="btn-secondary text-sm">
                        {t('Нет')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}

      {entries.length > shown && (
        <div className="pt-2">
          <button onClick={() => setShown((n) => n + PAGE)} className="btn-secondary text-sm">
            {t('Показать ещё')}
          </button>
        </div>
      )}
    </div>
  )
}
