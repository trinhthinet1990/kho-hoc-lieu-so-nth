import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { ORIGIN_TYPE_LABELS, type OriginType, type Subject } from '../../types/database'

interface ProfileStatRow {
  id: string
  role: 'student' | 'reviewer' | 'admin'
  status: 'pending' | 'active' | 'locked'
}

interface ResourceStatRow {
  id: string
  subject_id: string
  origin_type: OriginType
  is_published: boolean
}

interface SubmissionStatRow {
  id: string
  subject_id: string
  submitted_by: string
  status: string
}

interface ProgressStatRow {
  id: string
  status: 'accessed' | 'completed'
}

const ORIGIN_KEYS: OriginType[] = [
  'student_self',
  'teacher_authored',
  'student_guided',
  'co_created',
  'external_reference',
]

export function AdminEvidenceStatsTab() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [profiles, setProfiles] = useState<ProfileStatRow[]>([])
  const [resources, setResources] = useState<ResourceStatRow[]>([])
  const [submissions, setSubmissions] = useState<SubmissionStatRow[]>([])
  const [progressRows, setProgressRows] = useState<ProgressStatRow[]>([])

  const loadStats = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [subjectsRes, profilesRes, resourcesRes, submissionsRes, progressRes] = await Promise.all([
      supabase
        .from('subjects')
        .select('id, slug, name, description, icon, sort_order, is_published')
        .order('sort_order', { ascending: true }),
      supabase.from('profiles').select('id, role, status'),
      supabase.from('resources').select('id, subject_id, origin_type, is_published'),
      supabase.from('resource_submissions').select('id, subject_id, submitted_by, status'),
      supabase.from('progress').select('id, status'),
    ])

    const firstError =
      subjectsRes.error ||
      profilesRes.error ||
      resourcesRes.error ||
      submissionsRes.error ||
      progressRes.error

    if (firstError) {
      setError(firstError.message)
      setLoading(false)
      return
    }

    setSubjects((subjectsRes.data as Subject[]) ?? [])
    setProfiles((profilesRes.data as ProfileStatRow[]) ?? [])
    setResources((resourcesRes.data as ResourceStatRow[]) ?? [])
    setSubmissions((submissionsRes.data as SubmissionStatRow[]) ?? [])
    setProgressRows((progressRes.data as ProgressStatRow[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadStats())
  }, [loadStats])

  const studentProfiles = profiles.filter((p) => p.role === 'student')
  const activeStudentsCount = studentProfiles.filter((p) => p.status === 'active').length
  const pendingStudentsCount = studentProfiles.filter((p) => p.status === 'pending').length
  const studentIdSet = new Set(studentProfiles.map((p) => p.id))

  const publishedResources = resources.filter((r) => r.is_published)

  const accessedCount = progressRows.filter((p) => p.status === 'accessed').length
  const completedCount = progressRows.filter((p) => p.status === 'completed').length
  const totalProgressCount = progressRows.length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            Thống kê minh chứng SKKN
          </h2>
          <p className="text-sm text-slate-600">
            Số liệu thực tế tổng hợp trực tiếp từ cơ sở dữ liệu phục vụ báo cáo sáng kiến kinh
            nghiệm.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới số liệu
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          Không tải được số liệu thống kê: {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          Đang tổng hợp số liệu minh chứng...
        </div>
      ) : (
        <>
          {/* Thẻ tóm tắt tài khoản học sinh & tiến trình học tập */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Users className="h-4 w-4 text-emerald-600" />
                Học sinh đã duyệt (active)
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{activeStudentsCount}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Clock className="h-4 w-4 text-amber-600" />
                Học sinh chờ duyệt (pending)
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{pendingStudentsCount}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <BookOpen className="h-4 w-4 text-blue-600" />
                Lượt truy cập (progress)
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{totalProgressCount}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Đang học (accessed): {accessedCount}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Lượt hoàn thành (completed)
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{completedCount}</p>
            </div>
          </div>

          {/* Bảng thống kê ĐỘNG theo từng môn học */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <FileCheck2 className="h-4 w-4 text-blue-600" />
              Thống kê học liệu &amp; sản phẩm học sinh theo môn học
            </h3>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Môn học</th>
                    <th className="px-4 py-3 text-right">Học liệu đã xuất bản</th>
                    <th className="px-4 py-3 text-right">Sản phẩm HS đã gửi</th>
                    <th className="px-4 py-3 text-right">Sản phẩm HS đã duyệt công khai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {subjects.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                        Chưa có môn học nào trong bảng subjects.
                      </td>
                    </tr>
                  ) : (
                    subjects.map((subject) => {
                      const publishedCount = publishedResources.filter(
                        (r) => r.subject_id === subject.id,
                      ).length
                      const studentSubsOfSubject = submissions.filter(
                        (s) => s.subject_id === subject.id && studentIdSet.has(s.submitted_by),
                      )
                      const studentSentCount = studentSubsOfSubject.length
                      const studentPublishedCount = studentSubsOfSubject.filter(
                        (s) => s.status === 'published',
                      ).length

                      return (
                        <tr key={subject.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {subject.name}
                            {!subject.is_published && (
                              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                                Đang ẩn
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">
                            {publishedCount}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">
                            {studentSentCount}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                            {studentPublishedCount}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-50 text-sm font-bold text-slate-900">
                  <tr>
                    <td className="px-4 py-3">Tổng cộng ({subjects.length} môn)</td>
                    <td className="px-4 py-3 text-right">{publishedResources.length}</td>
                    <td className="px-4 py-3 text-right">
                      {submissions.filter((s) => studentIdSet.has(s.submitted_by)).length}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {
                        submissions.filter(
                          (s) => studentIdSet.has(s.submitted_by) && s.status === 'published',
                        ).length
                      }
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Tổng học liệu đã xuất bản chia theo 5 loại nguồn gốc */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Học liệu đã xuất bản theo 5 loại nguồn gốc ({publishedResources.length})
            </h3>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Nguồn gốc học liệu</th>
                    <th className="px-4 py-3 text-right">Số lượng đã xuất bản</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {ORIGIN_KEYS.map((originKey) => {
                    const count = publishedResources.filter(
                      (r) => r.origin_type === originKey,
                    ).length
                    return (
                      <tr key={originKey} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-slate-800">
                          {ORIGIN_TYPE_LABELS[originKey]}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {count}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
