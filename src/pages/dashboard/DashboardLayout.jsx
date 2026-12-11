import { Suspense, useEffect } from 'react'
import PageLoader from '../../components/PageLoader.jsx'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useStore } from '../../store/StoreContext.jsx'
import { isQboxOperator, isTrainerAdmin } from '../../lib/roles'
import { ensureDailyBackup } from '../../lib/backup'
import Avatar from '../../components/Avatar.jsx'
import CreatorCard from '../../components/CreatorCard.jsx'
import ThemeToggle from '../../components/ThemeToggle.jsx'
import logo from '../../assets/logo.jpeg'
import { msg, useI18n } from '../../i18n/I18nContext.jsx'

// Меню разбито на группы по смыслу; у каждого пункта — значок и свой цвет.
// Отдельный вход для ответственного за Qbox — только очередь заявок.
const QBOX_OPERATOR_MENU = [
  { title: msg('Qbox'), items: [{ to: 'qbox', icon: '🗝', label: msg('Выдача доступа Qbox'), tone: 'bg-violet-500' }] },
]

const MENU = [
  {
    title: msg('Моя работа'),
    items: [
      { to: 'overview', icon: '🏠', label: msg('Обзор'), tone: 'bg-sky-500' },
      { to: 'interns', icon: '🎓', label: msg('Список стажёров'), tone: 'bg-violet-500' },
      { to: 'whatsapp', icon: '💬', label: msg('Рассылка WhatsApp'), tone: 'bg-emerald-500' },
      { to: 'exam', icon: '📝', label: msg('Итоговый экзамен'), tone: 'bg-rose-500' },
    ],
  },
  {
    title: msg('Сбор и обучение'),
    items: [
      { to: 'settings', icon: '🗂', label: msg('Настройки сбора'), tone: 'bg-sky-600' },
      { to: 'ispring', icon: '🔐', label: msg('Логины iSpring'), tone: 'bg-teal-500' },
      { to: 'qbox', icon: '🗝', label: msg('Доступ Qbox'), tone: 'bg-violet-500' },
      { to: 'rules', icon: '📜', label: msg('Правила программы'), tone: 'bg-amber-500' },
      { to: 'knowledge', icon: '📚', label: msg('База знаний'), tone: 'bg-violet-600' },
      { to: 'archive', icon: '🗄', label: msg('Архив'), tone: 'bg-navy-500' },
    ],
  },
  {
    title: msg('Управление'),
    adminOnly: true,
    items: [
      { to: 'trainers', icon: '👥', label: msg('Тренеры и отчёты'), tone: 'bg-violet-500' },
      { to: 'backups', icon: '🛟', label: msg('Резервные копии'), tone: 'bg-rose-500' },
    ],
  },
]

export default function DashboardLayout() {
  const { t } = useI18n()
  const { data, currentTrainer, logout } = useStore()
  const navigate = useNavigate()
  const location = useLocation()
  const admin = isTrainerAdmin(currentTrainer)
  const operator = isQboxOperator(currentTrainer)

  // Ответственному за Qbox остальные разделы не нужны — всегда ведём в очередь заявок.
  const onOperatorPage = /\/dashboard\/(qbox|profile)$/.test(location.pathname)
  useEffect(() => {
    if (operator && !onOperatorPage) navigate('/dashboard/qbox', { replace: true })
  }, [operator, onOperatorPage, navigate])

  useEffect(() => {
    ensureDailyBackup(data, currentTrainer)
  }, [data, currentTrainer])
  const visibleMenu = operator ? QBOX_OPERATOR_MENU : MENU.filter((section) => !section.adminOnly || admin)

  function handleLogout() {
    logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-navy-800 text-white shrink-0">
        <div className="relative overflow-hidden p-4 border-b border-navy-700">
          <img
            src={logo}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-16 -top-16 w-[420px] max-w-none opacity-100 mix-blend-multiply saturate-[2.5] contrast-150 brightness-125"
          />
          <div className="relative font-bold">{operator ? t('Кабинет Qbox') : t('Кабинет тренера')}</div>
          <NavLink
            to="profile"
            className={({ isActive }) =>
              'relative flex items-center gap-2 mt-2 -mx-2 px-2 py-1.5 rounded-lg transition-colors ' +
              (isActive ? 'bg-navy-700' : 'hover:bg-navy-700/60')
            }
          >
            <Avatar
              src={currentTrainer?.photo}
              name={currentTrainer?.name}
              position={currentTrainer?.photoPosition}
              size={44}
            />
            <div className="text-sm text-navy-300">{currentTrainer?.name}</div>
          </NavLink>
        </div>
        {/* На телефоне меню — горизонтальная лента, на компьютере — группы с заголовками. */}
        <nav className="p-2 lg:p-3 flex lg:flex-col gap-1 lg:gap-4 overflow-x-auto">
          {visibleMenu.map((section) => (
            <div key={section.title} className="contents lg:block lg:space-y-1">
              <div className="hidden lg:block px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-navy-400">
                {t(section.title)}
              </div>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    'group flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-xl text-sm whitespace-nowrap transition-colors ' +
                    (isActive
                      ? 'bg-white/10 text-white font-semibold ring-1 ring-white/10 shadow-sm'
                      : 'text-navy-200 hover:bg-white/5 hover:text-white')
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={
                          'w-7 h-7 shrink-0 rounded-lg grid place-items-center text-[15px] transition-all ' +
                          (isActive ? item.tone + ' shadow-md scale-105' : 'bg-navy-700/70 group-hover:bg-navy-600')
                        }
                        aria-hidden
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{t(item.label)}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="p-4 mt-auto border-t border-navy-700 hidden lg:block space-y-3">
          <CreatorCard />
          <div className="flex items-center justify-between">
            <button onClick={handleLogout} className="text-sm text-navy-300 hover:text-white">
              {t('Выйти')}
            </button>
            <ThemeToggle className="!bg-navy-700 !border-navy-600 !text-navy-100 hover:!bg-navy-600" />
          </div>
        </div>
      </aside>

      <div className="relative flex-1 min-w-0 flex flex-col">
        <img
          src={logo}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] sm:w-[640px] lg:w-[900px] max-w-none opacity-[0.05] mix-blend-multiply saturate-150 z-0"
        />
        <div className="relative z-10 lg:hidden p-3 bg-white dark:bg-navy-900 border-b border-navy-100 dark:border-navy-800 flex items-center justify-between">
          <ThemeToggle />
          <button
            onClick={handleLogout}
            className="text-sm text-navy-500 hover:text-navy-700 dark:text-navy-400 dark:hover:text-navy-200"
          >
            {t('Выйти')}
          </button>
        </div>
        <main className="relative z-10 flex-1 p-4 sm:p-6 max-w-[1760px] w-full mx-auto">
          <div key={location.pathname} className="animate-fadein">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
