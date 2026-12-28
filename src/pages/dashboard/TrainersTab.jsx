import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../../store/StoreContext.jsx'
import { isQboxOperator, isTrainerAdmin } from '../../lib/roles'
import { getDb, hasFirebaseConfig } from '../../lib/firebase'
import { PRESENCE_DOC } from '../../lib/presence'
import AvatarEditor from '../../components/AvatarEditor.jsx'
import Avatar from '../../components/Avatar.jsx'
import TrainerJournal from '../../components/TrainerJournal.jsx'
import ReportsPanel from '../../components/ReportsPanel.jsx'
import { PageHero, SegTabs } from '../../components/ui/Page.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

export default function TrainersTab() {
  const { t: tr, formatDateTime } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const [visiblePasswords, setVisiblePasswords] = useState({})
  // Какие карточки раскрыты: { [trainerId]: 'profile' | 'journal' }
  const [openPanel, setOpenPanel] = useState({})
  const [lastSeen, setLastSeen] = useState({})
  const admin = isTrainerAdmin(currentTrainer)
  // Вкладка раздела: список тренеров или отчёты (?view=reports — чтобы старые ссылки вели сюда).
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'reports' ? 'reports' : 'trainers'
  function changeView(next) {
    setParams(next === 'reports' ? { view: 'reports' } : {}, { replace: true })
  }

  // Время последнего входа каждого тренера — один небольшой документ app/presence.
  useEffect(() => {
    if (!hasFirebaseConfig || !admin) return
    return onSnapshot(
      doc(getDb(), 'app', PRESENCE_DOC),
      (snap) => setLastSeen(snap.data() || {}),
      (err) => console.error('Presence load failed', err),
    )
  }, [admin])

  function patchTrainer(id, patch) {
    update((prev) => ({
      ...prev,
      trainers: prev.trainers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }))
  }

  function togglePassword(id) {
    setVisiblePasswords((v) => ({ ...v, [id]: !v[id] }))
  }

  function togglePanel(id, panel) {
    setOpenPanel((p) => ({ ...p, [id]: p[id] === panel ? null : panel }))
  }

  if (!admin) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-bold">{tr('Тренеры')}</h1>
        <p className="text-navy-400 dark:text-navy-500">{tr('Этот раздел доступен только главному логину.')}</p>
      </div>
    )
  }

  const activeGroups = data.groups.filter((g) => !g.archived)

  return (
    <div className="space-y-6">
      <PageHero
        icon="👥"
        gradient="violet"
        title={tr('Тренеры')}
        subtitle={tr('У каждого тренера — его данные и полная история действий: входы в кабинет, что, где и когда он изменял. Отменить или исправить действие тренера может только главный логин.')}
        tiles={[
          { icon: '👤', accent: 'bg-violet-400/40', label: tr('Тренеров'), value: data.trainers.length },
          { icon: '🗂', accent: 'bg-sky-400/30', label: tr('Активных групп'), value: activeGroups.length },
          {
            icon: '🔑',
            accent: 'bg-success-500/40',
            label: tr('Заходили сегодня'),
            value: data.trainers.filter((t) => lastSeen[t.id] && new Date(lastSeen[t.id]).toDateString() === new Date().toDateString()).length,
          },
        ]}
      />

      <SegTabs
        value={view}
        onChange={changeView}
        items={[
          { key: 'trainers', icon: '👥', label: tr('Тренеры'), count: data.trainers.length },
          { key: 'reports', icon: '📊', label: tr('Отчёты') },
        ]}
      />

      {view === 'reports' ? (
        <ReportsPanel />
      ) : (
      <>

      <div className="space-y-3">
        {data.trainers.map((t) => {
          const panel = openPanel[t.id]
          const groupsCount = activeGroups.filter((g) => g.ownerId === t.id).length
          const seen = lastSeen[t.id]
          return (
            <div
              key={t.id}
              className={
                'rounded-2xl border bg-white dark:bg-navy-900 overflow-hidden transition-shadow ' +
                (panel ? 'border-sky-300 dark:border-sky-500/40 shadow-md' : 'border-navy-100 dark:border-navy-800')
              }
            >
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar src={t.photo} name={t.name} position={t.photoPosition} size={48} zoom />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-lg">{t.name}</span>
                    {isQboxOperator(t) && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-500 text-white">🗝 {tr('Выдаёт доступ Qbox')}</span>
                    )}
                    {isTrainerAdmin(t) && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-warning-500 text-white">
                        ★ {tr('Главный логин')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-500 dark:text-navy-400">
                    <span>@{t.login}</span>
                    <span>👥 {tr('Активных групп: {n}', { n: groupsCount })}</span>
                    <span className={seen ? 'text-success-600 dark:text-success-400' : ''}>
                      🔑 {tr('Последний вход:')} {seen ? formatDateTime(seen) : tr('нет данных')}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => togglePanel(t.id, 'journal')}
                    className={
                      'px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ' +
                      (panel === 'journal'
                        ? 'bg-sky-500 text-white'
                        : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20')
                    }
                  >
                    📜 {tr('Действия')} {panel === 'journal' ? '▴' : '▾'}
                  </button>
                  <button
                    onClick={() => togglePanel(t.id, 'profile')}
                    className={
                      'px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ' +
                      (panel === 'profile'
                        ? 'bg-navy-700 text-white dark:bg-navy-200 dark:text-navy-900'
                        : 'bg-navy-50 text-navy-700 hover:bg-navy-100 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700')
                    }
                  >
                    ⚙️ {tr('Данные')} {panel === 'profile' ? '▴' : '▾'}
                  </button>
                </div>
              </div>

              {panel === 'journal' && (
                <div className="border-t border-navy-100 dark:border-navy-800 px-4 pb-4 max-h-[70vh] overflow-y-auto animate-fadein">
                  <TrainerJournal trainerId={t.id} />
                </div>
              )}

              {panel === 'profile' && (
                <div className="border-t border-navy-100 dark:border-navy-800 p-4 space-y-4 animate-fadein">
                  <AvatarEditor
                    photo={t.photo}
                    position={t.photoPosition}
                    name={t.name}
                    size={96}
                    onPhotoChange={(photo) => patchTrainer(t.id, { photo })}
                    onPositionChange={(photoPosition) => patchTrainer(t.id, { photoPosition })}
                    onRemove={() => patchTrainer(t.id, { photo: '', photoPosition: null })}
                  />

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="field-label">{tr('Имя')}</label>
                      <input className="field-input" value={t.name} onChange={(e) => patchTrainer(t.id, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="field-label">{tr('Почта')}</label>
                      <input
                        type="email"
                        className="field-input"
                        value={t.email || ''}
                        onChange={(e) => patchTrainer(t.id, { email: e.target.value })}
                        placeholder="name@example.com"
                      />
                    </div>
                    <div>
                      <label className="field-label">{tr('Телефон')}</label>
                      <input
                        type="tel"
                        className="field-input"
                        value={t.phone || ''}
                        onChange={(e) => patchTrainer(t.id, { phone: e.target.value })}
                        placeholder="+7 700 000 00 00"
                      />
                    </div>
                    <div>
                      <label className="field-label">{tr('Логин')}</label>
                      <input className="field-input" value={t.login} onChange={(e) => patchTrainer(t.id, { login: e.target.value })} />
                    </div>
                    <div>
                      <label className="field-label">{tr('Пароль')}</label>
                      <div className="flex items-center gap-2">
                        <input
                          type={visiblePasswords[t.id] ? 'text' : 'password'}
                          className="field-input"
                          value={t.password}
                          onChange={(e) => patchTrainer(t.id, { password: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => togglePassword(t.id)}
                          className="text-xs text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200 shrink-0"
                        >
                          {visiblePasswords[t.id] ? tr('Скрыть') : tr('Показать')}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={isTrainerAdmin(t)}
                          onChange={(e) => patchTrainer(t.id, { isAdmin: e.target.checked })}
                          className="w-4 h-4"
                        />
                        {tr('Главный логин')}
                      </label>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm" title={tr('Не тренер: видит только заявки на доступ в Qbox и отмечает «Доступ выдан»')}>
                        <input
                          type="checkbox"
                          checked={t.qboxOperator === true}
                          disabled={isTrainerAdmin(t)}
                          onChange={(e) => patchTrainer(t.id, { qboxOperator: e.target.checked })}
                          className="w-4 h-4"
                        />
                        {tr('Выдаёт доступ в Qbox (только этот раздел)')}
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}

        {/* Действия без входа — анкеты руководителей и автоматические действия сайта */}
        <div
          className={
            'rounded-2xl border border-dashed bg-white/70 dark:bg-navy-900/70 overflow-hidden ' +
            (openPanel.guest ? 'border-sky-300 dark:border-sky-500/40' : 'border-navy-200 dark:border-navy-700')
          }
        >
          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="w-12 h-12 rounded-full grid place-items-center text-2xl bg-navy-50 dark:bg-navy-800">📝</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{tr('Без входа (анкеты)')}</div>
              <div className="text-xs text-navy-500 dark:text-navy-400">
                {tr('Анкеты руководителей и автоматические действия сайта (например, закрытие приёма по дате).')}
              </div>
            </div>
            <button
              onClick={() => togglePanel('guest', 'journal')}
              className={
                'px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ' +
                (openPanel.guest
                  ? 'bg-sky-500 text-white'
                  : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20')
              }
            >
              📜 {tr('Действия')} {openPanel.guest ? '▴' : '▾'}
            </button>
          </div>
          {openPanel.guest && (
            <div className="border-t border-navy-100 dark:border-navy-800 px-4 pb-4 max-h-[70vh] overflow-y-auto animate-fadein">
              <TrainerJournal trainerId={null} />
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  )
}
