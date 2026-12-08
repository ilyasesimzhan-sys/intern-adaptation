import { useStore } from '../../store/StoreContext.jsx'
import { isTrainerAdmin } from '../../lib/roles'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { EmptyNote, PageHero, Panel } from '../../components/ui/Page.jsx'

export default function KnowledgeBaseTab() {
  const { t } = useI18n()
  const { data, update, currentTrainer } = useStore()
  const admin = isTrainerAdmin(currentTrainer)
  const { knowledgeBaseUrl, knowledgeBaseNote } = data.settings

  function patchSettings(patch) {
    update((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
  }

  return (
    <div className="space-y-5">
      <PageHero
        icon="📚"
        gradient="violet"
        title={t('База знаний')}
        subtitle={knowledgeBaseNote || t('Материалы для тренеров: презентации, шаблоны и записи занятий.')}
      >
        {knowledgeBaseUrl && (
          <a
            href={knowledgeBaseUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-white text-violet-700 shadow hover:bg-violet-50 transition-colors"
          >
            📖 {t('Открыть базу знаний')} →
          </a>
        )}
      </PageHero>

      {!knowledgeBaseUrl && (
        <EmptyNote icon="🔗">
          {admin
            ? t('Вставьте ссылку ниже, чтобы она стала доступна остальным тренерам.')
            : t('Ссылка ещё не добавлена главным логином.')}
        </EmptyNote>
      )}

      {admin && (
        <Panel icon="⚙️" tone="bg-violet-500" title={t('Настройка ссылки')} sub={t('Видно только главному логину.')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label">{t('Ссылка на базу знаний')}</label>
              <input
                className="field-input"
                value={knowledgeBaseUrl || ''}
                onChange={(e) => patchSettings({ knowledgeBaseUrl: e.target.value })}
                placeholder="https://drive.google.com/..."
              />
            </div>
            <div>
              <label className="field-label">{t('Описание (необязательно)')}</label>
              <input
                className="field-input"
                value={knowledgeBaseNote || ''}
                onChange={(e) => patchSettings({ knowledgeBaseNote: e.target.value })}
                placeholder={t('Например: презентации, шаблоны и записи занятий')}
              />
            </div>
          </div>
        </Panel>
      )}
    </div>
  )
}
