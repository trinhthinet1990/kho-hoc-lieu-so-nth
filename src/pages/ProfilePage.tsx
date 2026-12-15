import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileUp,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Save,
  User as UserIcon,
} from 'lucide-react'
import { SubmissionFormModal } from '../components/SubmissionFormModal'
import { useAuth } from '../contexts/AuthContext'
import { useSubjects } from '../contexts/SubjectsContext'
import { supabase } from '../lib/supabase'
import {
  RESOURCE_TYPE_LABELS,
  SUBMISSION_STATUS_LABELS,
  USER_ROLE_LABELS,
  type ProgressStatus,
  type ResourceSubmission,
  type ResourceType,
  type SubmissionStatus,
} from '../types/database'

interface ProgressWithResource {
  id: string
  resource_id: string
  status: ProgressStatus
  last_accessed_at: string
  completed_at: string | null
  resources: {
    id: string
    title: string
    resource_type: ResourceType
    grade: number
    lesson_id: string | null
    subject_id: string
    subjects: {
      id: string
      name: string
      slug: string
    } | null
  } | null
}

interface SubmissionWithRelations extends ResourceSubmission {
  subjects: {
    name: string
    slug: string
  } | null
  lessons: {
    title: string
  } | null
}

const SUBMISSION_BADGE_CLASS: Record<SubmissionStatus, string> = {
  pending_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  content_approved: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  needs_revision: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
  rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  published: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
}

export function ProfilePage() {
  const { user, profile, loading, signInWithGoogle, refreshProfile } = useAuth()
  const { subjects } = useSubjects()

  const [fullName, setFullName] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [className, setClassName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [progressList, setProgressList] = useState<ProgressWithResource[]>([])
  const [progressLoading, setProgressLoading] = useState(false)
  const [progressError, setProgressError] = useState<string | null>(null)
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | ProgressStatus>('all')

  const [submissions, setSubmissions] = useState<SubmissionWithRelations[]>([])
  const [submissionsLoading, setSubmissionsLoading] = useState(false)
  const [submissionsError, setSubmissionsError] = useState<string | null>(null)
  const [editingSubmission, setEditingSubmission] = useState<SubmissionWithRelations | null>(null)

  useEffect(() => {
    if (!profile) return
    Promise.resolve().then(() => {
      setFullName(profile.full_name ?? '')
      setSchoolName(profile.school_name ?? '')
      setClassName(profile.class_name ?? '')
    })
  }, [profile])

  const uid = user?.id
  const profileStatus = profile?.status

  const loadSubmissions = useCallback(async () => {
    if (!uid || profileStatus !== 'active') return
    setSubmissionsLoading(true)
    setSubmissionsError(null)

    const { data, error } = await supabase
      .from('resource_submissions')
      .select('*, subjects(name, slug), lessons(title)')
      .eq('submitted_by', uid)
      .order('created_at', { ascending: false })

    if (error) {
      setSubmissionsError(error.message)
      setSubmissions([])
    } else {
      setSubmissions((data as unknown as SubmissionWithRelations[]) ?? [])
    }
    setSubmissionsLoading(false)
  }, [uid, profileStatus])

  useEffect(() => {
    if (!user?.id || profile?.status !== 'active') return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setProgressLoading(true)
        setProgressError(null)

        const { data, error } = await supabase
          .from('progress')
          .select(
            'id, resource_id, status, last_accessed_at, completed_at, resources(id, title, resource_type, grade, lesson_id, subject_id, subjects(id, name, slug))',
          )
          .eq('user_id', user.id)
          .order('last_accessed_at', { ascending: false })

        if (!isMounted) return
        if (error) {
          setProgressError(error.message)
          setProgressList([])
        } else {
          setProgressList((data as unknown as ProgressWithResource[]) ?? [])
        }
        setProgressLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setProgressError(err instanceof Error ? err.message : 'Không thể tải tiến trình học tập.')
        setProgressLoading(false)
      })

    void Promise.resolve().then(() => loadSubmissions())

    return () => {
      isMounted = false
    }
  }, [user?.id, profile?.status, loadSubmissions])

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    if (!user || profile?.status !== 'active') return

    setSaving(true)
    setSaveMessage(null)
    setSaveError(null)

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim() || null,
        school_name: schoolName.trim() || null,
        class_name: className.trim() || null,
      })
      .eq('id', user.id)

    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }

    await refreshProfile()
    setSaveMessage('Đã lưu thông tin cá nhân.')
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-12 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Đang tải thông tin tài khoản...
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <UserIcon className="mx-auto h-10 w-10 text-blue-600" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">Trang Cá nhân</h1>
          <p className="mt-2 text-sm text-slate-600">
            Vui lòng đăng nhập bằng tài khoản Google để xem hồ sơ và theo dõi tiến trình tự học của
            bạn.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <LogIn className="h-4 w-4" />
            Đăng nhập bằng Google
          </button>
        </div>
      </div>
    )
  }

  const filteredProgress = progressList.filter((item) => {
    if (!item.resources) return false
    if (subjectFilter !== 'all' && item.resources.subject_id !== subjectFilter) return false
    if (statusFilter !== 'all' && item.status !== statusFilter) return false
    return true
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Trang Cá nhân</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {profile?.email ?? user.email}
              {profile ? ` • ${USER_ROLE_LABELS[profile.role]}` : ''}
            </p>
          </div>
          {profile && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                profile.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : profile.status === 'locked'
                    ? 'bg-red-50 text-red-700 ring-1 ring-red-200'
                    : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              }`}
            >
              {profile.status === 'active'
                ? 'Đang hoạt động'
                : profile.status === 'locked'
                  ? 'Tạm khóa'
                  : 'Chờ phê duyệt'}
            </span>
          )}
        </div>
      </header>

      {/* Trạng thái chờ phê duyệt */}
      {profile?.status === 'pending' && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-2">
              <h2 className="text-base font-bold">
                Tài khoản của bạn đang chờ giáo viên phê duyệt để lưu tiến trình học tập và đóng góp
                sản phẩm
              </h2>
              <p className="text-sm leading-relaxed text-amber-900">
                Trong thời gian chờ phê duyệt, bạn vẫn có thể tự do xem toàn bộ học liệu và đề ôn
                tập công khai trên hệ thống.
              </p>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100/60"
              >
                <BookOpen className="h-4 w-4" />
                Khám phá học liệu công khai
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Trạng thái bị khóa */}
      {profile?.status === 'locked' && (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900 sm:p-6">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="text-base font-bold">Tài khoản đang tạm khóa</h2>
              <p className="mt-1 text-sm text-red-800">
                Tài khoản của bạn hiện bị tạm khóa quyền lưu tiến trình và đóng góp học liệu. Vui
                lòng liên hệ giáo viên quản trị để được hỗ trợ mở lại.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Tài khoản active: Cập nhật hồ sơ & Tiến trình học tập */}
      {profile?.status === 'active' && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">Thông tin cơ bản</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Cập nhật họ tên, trường và lớp để ghi nhận chính xác khi bạn học tập hoặc đóng góp học
              liệu.
            </p>

            <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Họ tên</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Trường</label>
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="THPT ..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Lớp</label>
                  <input
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Ví dụ: 11A1"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
              </div>

              {saveError && (
                <p className="text-sm text-red-600">Không thể lưu thông tin: {saveError}</p>
              )}
              {saveMessage && (
                <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {saveMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Lưu thông tin
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  Tiến trình học tập của tôi
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Danh sách học liệu bạn đã mở xem và đã hoàn thành.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                >
                  <option value="all">Tất cả môn học</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | ProgressStatus)
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="accessed">Đang học</option>
                  <option value="completed">Đã hoàn thành</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              {progressLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  Đang tải tiến trình học tập...
                </div>
              ) : progressError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  Không tải được tiến trình: {progressError}
                </div>
              ) : filteredProgress.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  Chưa có học liệu nào trong mục này. Khi bạn mở xem bài học, hệ thống sẽ tự động
                  ghi nhận tại đây.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {filteredProgress.map((item) => {
                    const res = item.resources!
                    const targetLink = res.lesson_id
                      ? `/bai-hoc/${res.lesson_id}`
                      : `/mon/${res.subjects?.slug ?? ''}?tab=quiz&grade=${res.grade}`

                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                item.status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-blue-50 text-blue-700'
                              }`}
                            >
                              {item.status === 'completed' ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Đã hoàn thành
                                </>
                              ) : (
                                <>
                                  <Clock className="h-3.5 w-3.5" />
                                  Đang học
                                </>
                              )}
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              {res.subjects?.name ?? 'Môn học'} • Lớp {res.grade} •{' '}
                              {RESOURCE_TYPE_LABELS[res.resource_type]}
                            </span>
                          </div>
                          <p className="mt-1 truncate font-semibold text-slate-900">{res.title}</p>
                        </div>

                        <Link
                          to={targetLink}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          Mở lại
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Mục Học liệu đã gửi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                <FileUp className="h-5 w-5 text-blue-600" />
                Học liệu đã gửi
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Theo dõi trạng thái thẩm định chuyên môn và xuất bản các học liệu bạn đã đóng góp.
              </p>
            </div>

            <div className="mt-4">
              {submissionsLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  Đang tải danh sách học liệu đã gửi...
                </div>
              ) : submissionsError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  Không tải được học liệu đã gửi: {submissionsError}
                </div>
              ) : submissions.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  Bạn chưa gửi đóng góp học liệu nào. Hãy mở một bài học và bấm{' '}
                  <strong>&ldquo;Đóng góp học liệu&rdquo;</strong> để chia sẻ sản phẩm học tập.
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((sub) => (
                    <article
                      key={sub.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SUBMISSION_BADGE_CLASS[sub.status]}`}
                            >
                              {SUBMISSION_STATUS_LABELS[sub.status]}
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              {sub.subjects?.name ?? 'Môn học'} • Lớp {sub.grade} •{' '}
                              {RESOURCE_TYPE_LABELS[sub.resource_type]}
                            </span>
                          </div>

                          <h3 className="font-bold text-slate-900">{sub.title}</h3>
                          {sub.lessons?.title && (
                            <p className="text-xs text-slate-500">Bài học: {sub.lessons.title}</p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2">
                          {sub.status === 'needs_revision' && (
                            <button
                              type="button"
                              onClick={() => setEditingSubmission(sub)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Chỉnh sửa &amp; Gửi lại
                            </button>
                          )}
                          {sub.status === 'published' && sub.lesson_id && (
                            <Link
                              to={`/bai-hoc/${sub.lesson_id}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Xem trên bài học
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
                      </div>

                      {(sub.reviewer_note || sub.admin_note) && (
                        <div className="mt-3 space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                          {sub.reviewer_note && (
                            <p>
                              <strong className="text-slate-900">Nhận xét GV bộ môn:</strong>{' '}
                              {sub.reviewer_note}
                            </p>
                          )}
                          {sub.admin_note && (
                            <p>
                              <strong className="text-slate-900">Ghi chú Quản trị:</strong>{' '}
                              {sub.admin_note}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <SubmissionFormModal
            open={Boolean(editingSubmission)}
            onClose={() => setEditingSubmission(null)}
            onSubmitted={() => void loadSubmissions()}
            existingSubmission={editingSubmission}
            initialContext={
              editingSubmission
                ? {
                    subjectId: editingSubmission.subject_id,
                    subjectName: editingSubmission.subjects?.name ?? 'Môn học',
                    grade: editingSubmission.grade,
                    lessonId: editingSubmission.lesson_id ?? '',
                    lessonTitle: editingSubmission.lessons?.title ?? 'Học liệu cấp môn',
                  }
                : undefined
            }
          />
        </>
      )}
    </div>
  )
}
