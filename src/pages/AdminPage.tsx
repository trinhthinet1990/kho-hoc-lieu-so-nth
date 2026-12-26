import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileStack,
  FolderTree,
  GraduationCap,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { AdminAccountsTab } from '../components/admin/AdminAccountsTab'
import { AdminClassTrackingTab } from '../components/admin/AdminClassTrackingTab'
import { AdminCurriculumTab } from '../components/admin/AdminCurriculumTab'
import { AdminEvidenceStatsTab } from '../components/admin/AdminEvidenceStatsTab'
import { AdminResourcesTab } from '../components/admin/AdminResourcesTab'
import { AdminReviewPublishTab } from '../components/admin/AdminReviewPublishTab'
import { AdminSubjectsTab } from '../components/admin/AdminSubjectsTab'
import { useAuth } from '../contexts/AuthContext'

type AdminTab =
  | 'subjects'
  | 'curriculum'
  | 'resources'
  | 'review_publish'
  | 'accounts'
  | 'class_tracking'
  | 'evidence_stats'

export function AdminPage() {
  const { loading, isAdminActive } = useAuth()
  const [activeTab, setActiveTab] = useState<AdminTab>('subjects')

  if (loading) {
    return (
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-12 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Đang kiểm tra quyền quản trị...
      </div>
    )
  }

  if (!isAdminActive) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-700 uppercase">
              <ShieldCheck className="h-4 w-4" />
              Khu vực Quản trị (Admin)
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              Quản lý Kho Học Liệu Số
            </h1>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'subjects'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Môn học
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('curriculum')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'curriculum'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FolderTree className="h-4 w-4" />
            Chương &amp; Bài học
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('resources')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'resources'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileStack className="h-4 w-4" />
            Học liệu chính thức
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('review_publish')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'review_publish'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            Duyệt &amp; Xuất bản
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'accounts'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="h-4 w-4" />
            Tài khoản &amp; Phân công
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('class_tracking')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'class_tracking'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            Theo dõi theo lớp
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('evidence_stats')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'evidence_stats'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Thống kê minh chứng
          </button>
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        {activeTab === 'subjects' && <AdminSubjectsTab />}
        {activeTab === 'curriculum' && <AdminCurriculumTab />}
        {activeTab === 'resources' && <AdminResourcesTab />}
        {activeTab === 'review_publish' && <AdminReviewPublishTab />}
        {activeTab === 'accounts' && <AdminAccountsTab />}
        {activeTab === 'class_tracking' && <AdminClassTrackingTab />}
        {activeTab === 'evidence_stats' && <AdminEvidenceStatsTab />}
      </section>
    </div>
  )
}
