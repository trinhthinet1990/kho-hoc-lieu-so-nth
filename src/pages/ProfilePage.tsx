import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileUp,
  History,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Save,
  User as UserIcon,
} from 'lucide-react'
import { ClassSelector, type ClassSelectionValue } from '../components/ClassSelector'
import { SubmissionFormModal } from '../components/SubmissionFormModal'
import {
  FREE_STUDENT_CLASS,
  getClassesByGrade,
  parseClassName,
} from '../constants/classes'
import { useAuth } from '../contexts/AuthContext'
import { useSubjects } from '../contexts/SubjectsContext'
import { validateRealFullName } from '../lib/profileName'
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

interface RecentAttemptRow {
  id: string
  resource_id: string
  score: number
  correct_count: number
  total_questions: number
  time_spent_seconds: number
  submitted_at: string
  resources: {
    id: string
    title: string
    grade: number
    subjects: {
      name: string
    } | null
  } | null
}

const SUBMISSION_BADGE_CLASS: Record<SubmissionStatus, string> = {
  pending_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  content_approved: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  needs_revision: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
  rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  published: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
}

function formatDurationReadable(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins === 0) return `${secs} giây`
  if (secs === 0) return `${mins} phút`
  return `${mins} phút ${secs} giây`
}

export function ProfilePage() {
  const { user, profile, loading, signInWithGoogle, refreshProfile } = useAuth()
  const { subjects } = useSubjects()

  const [fullName, setFullName] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [classSelection, setClassSelection] = useState<ClassSelectionValue>({
    studentType: null,
    grade: null,
    className: null,
  })
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [attempts, setAttempts] = useState<RecentAttemptRow[]>([])
  const [attemptsLoading, setAttemptsLoading] = useState(false)
  const [attemptsError, setAttemptsError] = useState<string | null>(null)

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
    const parsed = parseClassName(profile.class_name)
    Promise.resolve().then(() => {
      setFullName(profile.full_name ?? '')
      setSchoolName(profile.school_name ?? '')
      setClassSelection({
        studentType: profile.student_type ?? parsed.studentType,
        grade: profile.grade ?? parsed.grade,
        className: profile.class_name?.trim() || null,
      })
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
    if (!uid || profileStatus === 'locked') return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setAttemptsLoading(true)
        setAttemptsError(null)

        const { data, error } = await supabase
          .from('quiz_attempts')
          .select(
            'id, resource_id, score, correct_count, total_questions, time_spent_seconds, submitted_at, resources(id, title, grade, subjects(name))',
          )
          .eq('user_id', uid)
          .order('submitted_at', { ascending: false })
          .limit(15)

        if (!isMounted) return
        if (error) {
          setAttemptsError(error.message)
          setAttempts([])
        } else {
          setAttempts((data as unknown as RecentAttemptRow[]) ?? [])
        }
        setAttemptsLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setAttemptsError(
          err instanceof Error ? err.message : 'Không thể tải lịch sử làm bài kiểm tra.',
        )
        setAttemptsLoading(false)
      })

    return () => {
      isMounted = false
    }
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
    if (!user || !profile || profile.status === 'locked') return

    const nameCheck = validateRealFullName(fullName)
    if (!nameCheck.valid) {
      setSaveError(nameCheck.error)
      setSaveMessage(null)
      return
    }

    if (profile.role === 'student') {
      if (!classSelection.studentType) {
        setSaveError('Vui lòng chọn đối tượng: Học sinh trong trường hoặc Học sinh tự do.')
        setSaveMessage(null)
        return
      }
      if (
        classSelection.studentType === 'school' &&
        (!classSelection.grade ||
          !classSelection.className ||
          !getClassesByGrade(classSelection.grade).includes(classSelection.className))
      ) {
        setSaveError('Vui lòng chọn đầy đủ Khối và Tên lớp hợp lệ.')
        setSaveMessage(null)
        return
      }
    }

    const nextStudentType = classSelection.studentType
    const nextGrade = nextStudentType === 'school' ? classSelection.grade : null
    const nextClassName =
      nextStudentType === 'free'
        ? FREE_STUDENT_CLASS
        : nextStudentType === 'school'
          ? classSelection.className
          : null

    setSaving(true)
    setSaveMessage(null)
    setSaveError(null)

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: nameCheck.normalized,
        school_name: schoolName.trim() || null,
        student_type: nextStudentType,
        grade: nextGrade,
        class_name: nextClassName,
      })
      .eq('id', user.id)

    if (error) {
      setSaving(false)
      setSaveError(error.message)
      return
    }

    setFullName(nameCheck.normalized)
    await refreshProfile()
    setSaving(false)
    setSaveMessage('Đã cập nhật thông tin cá nhân và lớp học thành công.')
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
          <h1 className="mt-3 text-xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
          <p className="mt-2 text-sm text-slate-600">
            Vui lòng đăng nhập bằng tài khoản Google để xem hồ sơ, chọn lớp học và theo dõi tiến
            trình tự học của bạn.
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

  const displayName = profile?.full_name?.trim() || user.email || 'Tài khoản'
  const avatarUrl =
    profile?.avatar_url || (user.user_metadata?.avatar_url as string | undefined) || null

  const filteredProgress = progressList.filter((item) => {
    if (!item.resources) return false
    if (subjectFilter !== 'all' && item.resources.subject_id !== subjectFilter) return false
    if (statusFilter !== 'all' && item.status !== statusFilter) return false
    return true
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Thẻ thông tin tài khoản hiện tại */}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <UserIcon className="h-7 w-7" />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold text-slate-900 sm:text-2xl">
                  {displayName}
                </h1>
                {profile?.class_name?.trim() && (
                  <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-bold text-blue-700 ring-1 ring-blue-200">
                    {profile.class_name}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-sm text-slate-600">
                {profile?.email ?? user.email}
                {profile ? ` • ${USER_ROLE_LABELS[profile.role]}` : ''}
              </p>
            </div>
          </div>

          {profile && (
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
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
                Trong thời gian chờ phê duyệt, bạn vẫn có thể tự do xem toàn bộ học liệu, làm đề
                kiểm tra trực tuyến và cập nhật chính xác lớp học của mình ở bên dưới.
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

      {/* Khối Chỉnh sửa thông tin & Đổi lớp */}
      {profile && profile.status !== 'locked' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            Chỉnh sửa thông tin &amp; Đổi lớp
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Cập nhật họ tên và chọn đúng khối/lớp học (hoặc chuyển sang Học sinh tự do) để hệ thống
            thống kê chính xác.
          </p>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Họ và tên <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Trường THPT
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="THPT ..."
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Chọn lớp học {profile.role === 'student' && <span className="text-red-500">*</span>}
              </p>
              <ClassSelector
                studentType={classSelection.studentType}
                grade={classSelection.grade}
                className={classSelection.className}
                onChange={setClassSelection}
                disabled={saving}
              />
            </div>

            {saveError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                Không thể lưu thông tin: {saveError}
              </div>
            )}
            {saveMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{saveMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Lưu thay đổi
            </button>
          </form>
        </section>
      )}

      {/* Bảng Lịch sử làm bài gần đây của tôi */}
      {profile && profile.status !== 'locked' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                <History className="h-5 w-5 text-blue-600" />
                Lịch sử làm bài gần đây của tôi
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Các lượt nộp bài trắc nghiệm trực tuyến gần đây nhất của bạn.
              </p>
            </div>
          </div>

          <div className="mt-4">
            {attemptsLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                Đang tải lịch sử làm bài...
              </div>
            ) : attemptsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                Không tải được lịch sử làm bài: {attemptsError}
              </div>
            ) : attempts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Bạn chưa nộp bài kiểm tra trực tuyến nào. Hãy chọn một đề kiểm tra trong môn học để
                bắt đầu làm bài.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Đề kiểm tra</th>
                      <th className="px-4 py-3">Điểm</th>
                      <th className="px-4 py-3">Số câu đúng</th>
                      <th className="px-4 py-3">Thời gian làm</th>
                      <th className="px-4 py-3">Ngày nộp</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {attempts.map((attempt) => {
                      const scoreValue = Number(attempt.score)
                      const submittedAtText = new Date(attempt.submitted_at).toLocaleString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })

                      return (
                        <tr key={attempt.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">
                              {attempt.resources?.title ?? 'Đề kiểm tra'}
                            </p>
                            {attempt.resources && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {attempt.resources.subjects?.name ?? 'Môn học'} • Lớp{' '}
                                {attempt.resources.grade}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                              <Award className="h-3.5 w-3.5" />
                              {Number.isFinite(scoreValue) ? scoreValue.toFixed(2) : attempt.score} /
                              10
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                            {attempt.correct_count}/{attempt.total_questions}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                            {formatDurationReadable(attempt.time_spent_seconds)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                            {submittedAtText}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Link
                              to={`/kiem-tra/${attempt.resource_id}?attempt=${attempt.id}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                              Xem lại bài
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tài khoản active: Tiến trình học tập & Học liệu đã gửi */}
      {profile?.status === 'active' && (
        <>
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
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ProgressStatus)}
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
