import { useStore } from '../../store/StoreContext.jsx'
import { isTrainerAdmin } from '../../lib/roles'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { EmptyNote, PageHero, Panel } from '../../components/ui/Page.jsx'

export default function RulesTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const admin = isTrainerAdmin(currentTrainer)
  const rules = data.settings.programRules || ''
  // Абзацы правил — для красивого просмотра карточками.
  const paragraphs = rules
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  function patchSettings(patch) {
    update((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="📜"
        gradient="amber"
        title={t('Правила адаптационной программы')}
        subtitle={
          admin
            ? t('Свободный текст с правилами адаптационной программы. Виден руководителям и стажёрам на странице прогресса и на главной странице сайта.')
            : t('Правила адаптационной программы. Редактировать их может только главный логин.')
        }
      />

      {admin && (
        <Panel
          icon="✏️"
          tone="bg-warning-500"
          title={t('Редактирование')}
          sub={t('Пустая строка между абзацами — новый пункт. Изменения сохраняются сразу.')}
        >
          <textarea
            className="field-input min-h-[260px] text-sm leading-relaxed"
            value={rules}
            onChange={(e) => patchSettings({ programRules: e.target.value })}
          />
        </Panel>
      )}

      <Panel icon="👁" tone="bg-sky-500" title={admin ? t('Так правила видят стажёры') : t('Правила')}>
        {paragraphs.length === 0 ? (
          <EmptyNote icon="📜">{t('Правила ещё не заполнены.')}</EmptyNote>
        ) : (
          <div className="space-y-2">
            {paragraphs.map((p, idx) => (
              <div
                key={idx}
                className="flex gap-3 rounded-xl border border-navy-100 dark:border-navy-800 border-l-4 border-l-amber-400 bg-amber-50/30 dark:bg-amber-500/5 px-3 py-2.5"
              >
                <span className="w-2 h-2 mt-2 shrink-0 rounded-full bg-gradient-to-br from-amber-500 to-rose-500" aria-hidden />
                <p className="text-sm whitespace-pre-wrap text-navy-700 dark:text-navy-200">{p}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
