import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider } from './contexts/AuthContext'
import { SubjectsProvider } from './contexts/SubjectsContext'
import { AiGuidePage } from './pages/AiGuidePage'
import { HomePage } from './pages/HomePage'
import { LessonPage } from './pages/LessonPage'
import { ProfilePage } from './pages/ProfilePage'
import { SubjectPage } from './pages/SubjectPage'

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })),
)
const ReviewPage = lazy(() =>
  import('./pages/ReviewPage').then((module) => ({ default: module.ReviewPage })),
)
const QuizTakePage = lazy(() =>
  import('./pages/QuizTakePage').then((module) => ({ default: module.QuizTakePage })),
)

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SubjectsProvider>
          <Layout>
            <Suspense
              fallback={
                <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-slate-500 sm:px-6">
                  Đang tải trang...
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/mon/:slug" element={<SubjectPage />} />
                <Route path="/bai-hoc/:id" element={<LessonPage />} />
                <Route path="/kiem-tra/:id" element={<QuizTakePage />} />
                <Route path="/huong-dan-ai" element={<AiGuidePage />} />
                <Route path="/ho-so" element={<ProfilePage />} />
                <Route path="/ca-nhan" element={<ProfilePage />} />
                <Route path="/duyet-bai" element={<ReviewPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </SubjectsProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
