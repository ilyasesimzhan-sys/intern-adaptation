import { useI18n } from '../i18n/I18nContext.jsx'

// Пока подгружается раздел — аккуратный индикатор вместо пустого места.
export default function PageLoader({ full = false }) {
  const { t } = useI18n()
  return (
    <div className={'flex flex-col items-center justify-center gap-3 text-sm text-navy-400 dark:text-navy-500 ' + (full ? 'min-h-screen' : 'py-20')}>
      <span className="w-8 h-8 rounded-full border-[3px] border-navy-200 dark:border-navy-700 border-t-sky-500 animate-spin" />
      {t('Загрузка...')}
    </div>
  )
}
