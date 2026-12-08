import { useState } from 'react'
import { useStore } from '../../store/StoreContext.jsx'
import { isTrainerAdmin } from '../../lib/roles'
import AvatarEditor from '../../components/AvatarEditor.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { PageHero, Panel } from '../../components/ui/Page.jsx'

export default function ProfileTab() {
  const { t: tr } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const [showPassword, setShowPassword] = useState(false)

  const trainer = data.trainers.find((t) => t.id === currentTrainer?.id)
  if (!trainer) return null
  const activeGroups = data.groups.filter((g) => !g.archived && g.ownerId === trainer.id).length

  function patch(fields) {
    update((prev) => ({
      ...prev,
      trainers: prev.trainers.map((t) => (t.id === trainer.id ? { ...t, ...fields } : t)),
    }))
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="🙋"
        gradient="rose"
        title={tr('Мой профиль')}
        subtitle={tr('Здесь можно изменить свои данные для входа в кабинет и контакты. Роль «Главный логин» назначает только главный тренер во вкладке «Тренеры».')}
        tiles={[
          { icon: '👤', accent: 'bg-white/20', label: tr('Имя'), value: <span className="text-base">{trainer.name}</span> },
          {
            icon: '★',
            accent: 'bg-warning-500/50',
            label: tr('Роль'),
            value: <span className="text-base">{isTrainerAdmin(trainer) ? tr('Главный логин') : tr('Бизнес-тренер')}</span>,
          },
          { icon: '🗂', accent: 'bg-sky-400/30', label: tr('Активных групп'), value: activeGroups },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Panel icon="📷" tone="bg-rose-500" title={tr('Фото')} className="lg:col-span-2">
          <AvatarEditor
            photo={trainer.photo}
            position={trainer.photoPosition}
            name={trainer.name}
            size={128}
            onPhotoChange={(photo) => patch({ photo })}
            onPositionChange={(photoPosition) => patch({ photoPosition })}
            onRemove={() => patch({ photo: '', photoPosition: null })}
          />
        </Panel>

        <div className="lg:col-span-3 space-y-4">
          <Panel icon="📇" tone="bg-sky-500" title={tr('Контакты')}>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="field-label">{tr('Имя')}</label>
                <input className="field-input" value={trainer.name} onChange={(e) => patch({ name: e.target.value })} />
              </div>
              <div>
                <label className="field-label">{tr('Почта')}</label>
                <input
                  type="email"
                  className="field-input"
                  value={trainer.email || ''}
                  onChange={(e) => patch({ email: e.target.value })}
                  placeholder="name@example.com"
                />
              </div>
              <div>
                <label className="field-label">{tr('Телефон')}</label>
                <input
                  type="tel"
                  className="field-input"
                  value={trainer.phone || ''}
                  onChange={(e) => patch({ phone: e.target.value })}
                  placeholder="+7 700 000 00 00"
                />
              </div>
            </div>
          </Panel>

          <Panel icon="🔑" tone="bg-violet-500" title={tr('Вход в кабинет')}>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label">{tr('Логин')}</label>
                <input className="field-input" value={trainer.login} onChange={(e) => patch({ login: e.target.value })} />
              </div>
              <div>
                <label className="field-label">{tr('Пароль')}</label>
                <div className="flex items-center gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="field-input"
                    value={trainer.password}
                    onChange={(e) => patch({ password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-xs text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200 shrink-0"
                  >
                    {showPassword ? tr('Скрыть') : tr('Показать')}
                  </button>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
