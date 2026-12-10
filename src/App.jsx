import { lazy as reactLazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import PageLoader from './components/PageLoader.jsx'
import { useStore } from './store/StoreContext.jsx'
import HomePage from './pages/HomePage.jsx'

// Главная грузится сразу, остальные страницы и разделы кабинета — только когда их открывают.
// Так первый заход на сайт (особенно с мобильного интернета) заметно быстрее.
// Если сайт обновили, пока вкладка была открыта, старых файлов разделов на сервере уже нет —
// тогда один раз перезагружаем страницу, и браузер берёт новую версию.
function lazy(load) {
  return reactLazy(() =>
    load().then(
      (mod) => {
        sessionStorage.removeItem('chunk-reload')
        return mod
      },
      (err) => {
        if (!sessionStorage.getItem('chunk-reload')) {
          sessionStorage.setItem('chunk-reload', '1')
          window.location.reload()
          return new Promise(() => {})
        }
        throw err
      },
    ),
  )
}
const SubmitPage = lazy(() => import('./pages/SubmitPage.jsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'))
const ProgressPage = lazy(() => import('./pages/ProgressPage.jsx'))
const CertificatePage = lazy(() => import('./pages/CertificatePage.jsx'))
const RulesPage = lazy(() => import('./pages/RulesPage.jsx'))
const DashboardLayout = lazy(() => import('./pages/dashboard/DashboardLayout.jsx'))
const OverviewTab = lazy(() => import('./pages/dashboard/OverviewTab.jsx'))
const SettingsTab = lazy(() => import('./pages/dashboard/SettingsTab.jsx'))
const ProfileTab = lazy(() => import('./pages/dashboard/ProfileTab.jsx'))
const TrainersTab = lazy(() => import('./pages/dashboard/TrainersTab.jsx'))
const RulesTab = lazy(() => import('./pages/dashboard/RulesTab.jsx'))
const InternsTab = lazy(() => import('./pages/dashboard/InternsTab.jsx'))
const ExamTab = lazy(() => import('./pages/dashboard/ExamTab.jsx'))
const WhatsAppTab = lazy(() => import('./pages/dashboard/WhatsAppTab.jsx'))
const IspringTab = lazy(() => import('./pages/dashboard/IspringTab.jsx'))
const QboxTab = lazy(() => import('./pages/dashboard/QboxTab.jsx'))
const ArchiveTab = lazy(() => import('./pages/dashboard/ArchiveTab.jsx'))
const KnowledgeBaseTab = lazy(() => import('./pages/dashboard/KnowledgeBaseTab.jsx'))
const BackupsTab = lazy(() => import('./pages/dashboard/BackupsTab.jsx'))

function RequireAuth({ children }) {
  const { currentTrainer } = useStore()
  if (!currentTrainer) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader full />}>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/submit" element={<SubmitPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/progress/:internId" element={<ProgressPage />} />
      <Route path="/certificate/:internId" element={<CertificatePage />} />
      <Route path="/rules" element={<RulesPage />} />
      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<OverviewTab />} />
        <Route path="settings" element={<SettingsTab />} />
        <Route path="profile" element={<ProfileTab />} />
        <Route path="trainers" element={<TrainersTab />} />
        <Route path="rules" element={<RulesTab />} />
        <Route path="interns" element={<InternsTab />} />
        <Route path="exam" element={<ExamTab />} />
        <Route path="whatsapp" element={<WhatsAppTab />} />
        <Route path="ispring" element={<IspringTab />} />
        <Route path="qbox" element={<QboxTab />} />
        <Route path="archive" element={<ArchiveTab />} />
        <Route path="knowledge" element={<KnowledgeBaseTab />} />
        {/* Журнал действий перенесён в «Тренеры» — старая ссылка ведёт туда. */}
        <Route path="journal" element={<Navigate to="../trainers" replace />} />
        <Route path="reports" element={<Navigate to="../trainers?view=reports" replace />} />
        <Route path="backups" element={<BackupsTab />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}
