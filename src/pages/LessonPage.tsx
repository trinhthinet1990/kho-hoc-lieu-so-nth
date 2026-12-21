import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gamepad2,
  HelpCircle,
  History,
  Image as ImageIcon,
  Loader2,
  LogIn,
  Maximize2,
  Minimize2,
  Play,
  PlayCircle,
  Plus,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { QuizAttemptsModal } from '../components/QuizAttemptsModal'
import { SubmissionFormModal } from '../components/SubmissionFormModal'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import {
  formatOriginLine,
  toDocumentPreviewUrl,
  toGoogleFormEmbedUrl,
  toYoutubeEmbedUrl,
} from '../lib/utils'
import {
  ASSESSMENT_TYPE_LABELS,
  RESOURCE_TYPE_LABELS,
  type ProgressStatus,
  type Resource,
  type ResourceType,
} from '../types/database'
import { countQuizQuestions, type QuizAttempt } from '../types/quiz'

interface LessonDetail {
  id: string
  title: string
  summary: string | null
  topics: {
    id: string
    grade: number
    title: string
    subjects: {
      id: string
      name: string
      slug: string
    } | null
  } | null
}

function ResourceTypeIcon({ type }: { type: ResourceType }) {
  switch (type) {
    case 'sketchnote':
      return <ImageIcon className="h-4 w-4 text-emerald-600" />
    case 'video':
      return <PlayCircle className="h-4 w-4 text-rose-600" />
    case 'game':
    case 'simulation':
    case 'interactive_app':
      return <Gamepad2 className="h-4 w-4 text-violet-600" />
    default:
      return <FileText className="h-4 w-4 text-blue-600" />
  }
}

export function LessonPage() {
  const { id } = useParams<{ id: string }>()
  const { user, profile, signInWithGoogle } = useAuth()
  const isActiveUser = Boolean(user && profile?.status === 'active')

  const [lesson, setLesson] = useState<LessonDetail | null>(null)
  const [resources, setResources] = useState<Resource[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [progressMap, setProgressMap] = useState<Record<string, ProgressStatus>>({})
  const [togglingProgressId, setTogglingProgressId] = useState<string | null>(null)
  const [attemptsByQuizId, setAttemptsByQuizId] = useState<Record<string, QuizAttempt[]>>({})
  const [historyQuiz, setHistoryQuiz] = useState<Resource | null>(null)

  const [contributeNotice, setContributeNotice] = useState<'login' | 'ineligible' | 'submitted' | null>(null)
  const [submissionModalOpen, setSubmissionModalOpen] = useState(false)

  // Phóng to Sketchnote trên điện thoại
  const [zoomImage, setZoomImage] = useState<{ url: string; title: string } | null>(null)
  const [zoomScale, setZoomScale] = useState(1)

  // Theo dõi các học liệu đang mở xem trước hoặc toàn màn hình
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({})
  const [fullscreenEmbedId, setFullscreenEmbedId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setLoading(true)
        setError(null)

        const isUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

        const lessonRes = await supabase
          .from('lessons')
          .select('id, title, summary, topics(id, grade, title, subjects(id, name, slug))')
          .eq(isUuid ? 'id' : 'slug', id)
          .limit(1)
          .maybeSingle()

        if (!isMounted) return

        if (lessonRes.error) {
          setError(lessonRes.error.message)
          setLesson(null)
          setResources([])
          setLoading(false)
          return
        }

        const foundLesson = (lessonRes.data as unknown as LessonDetail | null) ?? null
        setLesson(foundLesson)

        if (foundLesson) {
          const resourcesRes = await supabase
            .from('resources')
            .select('*')
            .eq('lesson_id', foundLesson.id)
            .eq('is_published', true)
            .order('sort_order', { ascending: true })

          if (!isMounted) return
          setResources((resourcesRes.data as Resource[] | null) ?? [])
        } else {
          setResources([])
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : 'Không thể tải bài học.')
        setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [id])

  // Tự động tải tiến trình hiện có và ghi nhận 'accessed' cho tài khoản active (giữ nguyên 'completed')
  useEffect(() => {
    if (!isActiveUser || !user?.id || resources.length === 0) return

    let isMounted = true
    const uid = user.id
    const resourceIds = resources.map((r) => r.id)

    Promise.resolve()
      .then(async () => {
        const { data: existingRows } = await supabase
          .from('progress')
          .select('resource_id, status')
          .eq('user_id', uid)
          .in('resource_id', resourceIds)

        if (!isMounted) return

        const map: Record<string, ProgressStatus> = {}
        for (const row of (existingRows as Array<{
          resource_id: string
          status: ProgressStatus
        }> | null) ?? []) {
          map[row.resource_id] = row.status
        }

        const missingIds = resourceIds.filter((rid) => !map[rid])
        if (missingIds.length > 0) {
          await supabase.from('progress').upsert(
            missingIds.map((rid) => ({
              user_id: uid,
              resource_id: rid,
              status: 'accessed' as const,
            })),
            { onConflict: 'user_id,resource_id', ignoreDuplicates: true },
          )

          if (!isMounted) return
          for (const rid of missingIds) {
            map[rid] = 'accessed'
          }
        }

        setProgressMap(map)
      })
      .catch(() => {
        // Không chặn trải nghiệm xem học liệu nếu lỗi ghi tiến trình
      })

    return () => {
      isMounted = false
    }
  }, [isActiveUser, user?.id, resources])

  const uidForQuiz = user?.id
  useEffect(() => {
    if (!uidForQuiz) {
      Promise.resolve().then(() => setAttemptsByQuizId({}))
      return
    }
    if (resources.length === 0) return
    const directQuizIds = resources
      .filter((r) => r.resource_type === 'quiz' && Boolean(r.quiz_data))
      .map((r) => r.id)
    if (directQuizIds.length === 0) return

    let isMounted = true
    Promise.resolve()
      .then(async () => {
        const { data } = await supabase
          .from('quiz_attempts')
          .select('*')
          .eq('user_id', uidForQuiz)
          .in('resource_id', directQuizIds)
          .order('submitted_at', { ascending: false })

        if (!isMounted || !data) return
        const grouped: Record<string, QuizAttempt[]> = {}
        for (const row of data as QuizAttempt[]) {
          if (!grouped[row.resource_id]) {
            grouped[row.resource_id] = []
          }
          grouped[row.resource_id].push(row)
        }
        setAttemptsByQuizId(grouped)
      })
      .catch(() => {
        // Bỏ qua nếu không tải được lịch sử làm bài
      })

    return () => {
      isMounted = false
    }
  }, [uidForQuiz, resources])

  async function handleToggleCompleted(resourceId: string) {
    if (!isActiveUser || !user?.id) return
    const current = progressMap[resourceId] ?? 'accessed'
    const nextStatus: ProgressStatus = current === 'completed' ? 'accessed' : 'completed'

    setTogglingProgressId(resourceId)
    const { error: upsertError } = await supabase.from('progress').upsert(
      {
        user_id: user.id,
        resource_id: resourceId,
        status: nextStatus,
      },
      { onConflict: 'user_id,resource_id' },
    )
    setTogglingProgressId(null)

    if (!upsertError) {
      setProgressMap((prev) => ({ ...prev, [resourceId]: nextStatus }))
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-12 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Đang tải nội dung bài học...
      </div>
    )
  }

  if (error || !lesson) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-semibold text-slate-900">
            {error ? `Không thể tải bài học: ${error}` : 'Bài học không tồn tại hoặc chưa xuất bản.'}
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Về trang chủ
          </Link>
        </div>
      </div>
    )
  }

  const subject = lesson.topics?.subjects
  const grade = lesson.topics?.grade ?? 11

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
        <Link to="/" className="hover:text-blue-600">
          Trang chủ
        </Link>
        <ChevronRight className="h-4 w-4 shrink-0" />
        {subject && (
          <>
            <Link to={`/mon/${subject.slug}?grade=${grade}`} className="hover:text-blue-600">
              {subject.name} (Lớp {grade})
            </Link>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </>
        )}
        <span className="truncate font-medium text-slate-800">{lesson.title}</span>
      </nav>

      {/* Tiêu đề & tóm tắt bài học */}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700">
              {subject && (
                <span className="rounded-full bg-blue-50 px-2.5 py-1">
                  {subject.name} • Lớp {grade}
                </span>
              )}
              {lesson.topics && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                  {lesson.topics.title}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-xl font-bold text-slate-900 sm:text-2xl">{lesson.title}</h1>
            {lesson.summary && (
              <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                {lesson.summary}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                setContributeNotice('login')
                return
              }
              if (profile?.status !== 'active') {
                setContributeNotice('ineligible')
                return
              }
              setContributeNotice(null)
              setSubmissionModalOpen(true)
            }}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Đóng góp học liệu
          </button>
        </div>

        {contributeNotice === 'login' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-900">
            <span>Vui lòng đăng nhập bằng Google để đóng góp học liệu cho bài học này.</span>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <LogIn className="h-3.5 w-3.5" />
              Đăng nhập bằng Google
            </button>
          </div>
        )}

        {contributeNotice === 'ineligible' && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              {profile?.status === 'locked'
                ? 'Tài khoản của bạn hiện đang tạm khóa, chưa đủ điều kiện gửi học liệu.'
                : 'Tài khoản của bạn đang chờ giáo viên phê duyệt, chưa đủ điều kiện gửi học liệu.'}
            </span>
          </div>
        )}

        {contributeNotice === 'submitted' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              Đã gửi học liệu thành công! Giáo viên bộ môn sẽ thẩm định trước khi xuất bản.
            </span>
            <Link to="/ca-nhan" className="text-xs font-semibold text-emerald-800 underline">
              Xem trạng thái tại Trang cá nhân
            </Link>
          </div>
        )}
      </header>

      {/* Danh sách học liệu mạch lạc, không chia cứng khu vực GV/HS */}
      <section className="space-y-5">
        {resources.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Chưa có học liệu nào được xuất bản cho bài học này.
          </div>
        ) : (
          resources.map((item) => {
            const safeUrl = item.url ?? ''
            const youtubeUrl = item.resource_type === 'video' ? toYoutubeEmbedUrl(safeUrl) : null
            const docPreviewUrl =
              item.resource_type === 'document' || item.resource_type === 'other'
                ? toDocumentPreviewUrl(safeUrl)
                : null
            const formEmbedUrl = item.resource_type === 'quiz' ? toGoogleFormEmbedUrl(safeUrl) : null
            const isFullscreen = fullscreenEmbedId === item.id
            const isInteractive =
              item.resource_type === 'game' ||
              item.resource_type === 'simulation' ||
              item.resource_type === 'interactive_app'
            const quizAttempts = attemptsByQuizId[item.id] ?? []
            const bestQuizScore =
              quizAttempts.length > 0
                ? Math.max(...quizAttempts.map((a) => Number(a.score)))
                : null

            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="border-b border-slate-100 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        <ResourceTypeIcon type={item.resource_type} />
                        {RESOURCE_TYPE_LABELS[item.resource_type]}
                      </span>

                      {item.resource_type === 'quiz' && item.assessment_type && (
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                          {ASSESSMENT_TYPE_LABELS[item.assessment_type]}
                        </span>
                      )}

                      {item.resource_type === 'quiz' && item.duration_minutes && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          {item.duration_minutes} phút
                        </span>
                      )}

                      {item.resource_type === 'quiz' && item.quiz_data && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                          <HelpCircle className="h-3.5 w-3.5" />
                          {countQuizQuestions(item.quiz_data)} câu
                        </span>
                      )}

                      {user &&
                        item.resource_type === 'quiz' &&
                        item.quiz_data &&
                        bestQuizScore !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <Award className="h-3.5 w-3.5" />
                            Điểm cao nhất: {bestQuizScore.toFixed(2)}/10
                          </span>
                        )}
                    </div>

                    {isActiveUser && (
                      <button
                        type="button"
                        onClick={() => void handleToggleCompleted(item.id)}
                        disabled={togglingProgressId === item.id}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-60 ${
                          progressMap[item.id] === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {togglingProgressId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : progressMap[item.id] === 'completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                        {progressMap[item.id] === 'completed'
                          ? 'Đã hoàn thành'
                          : 'Đánh dấu đã hoàn thành'}
                      </button>
                    )}
                  </div>

                  <h2 className="mt-2.5 text-base font-bold text-slate-900 sm:text-lg">
                    {item.title}
                  </h2>
                  {item.description && (
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.description}</p>
                  )}
                </div>

                {/* Nội dung hiển thị theo từng loại học liệu */}
                <div className="p-5">
                  {item.resource_type === 'sketchnote' && item.url && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setZoomScale(1)
                          setZoomImage({ url: item.url ?? '', title: item.title })
                        }}
                        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={item.url}
                          alt={item.title}
                          loading="lazy"
                          className="mx-auto max-h-[520px] w-full object-contain"
                        />
                        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
                          <ZoomIn className="h-3.5 w-3.5" />
                          Chạm để phóng to
                        </span>
                      </button>
                    </div>
                  )}

                  {item.resource_type === 'video' && (
                    <div className="space-y-3">
                      {youtubeUrl ? (
                        <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                          <iframe
                            src={youtubeUrl}
                            title={item.title}
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                        >
                          <PlayCircle className="h-4 w-4" />
                          Mở video bài giảng
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      ) : null}
                    </div>
                  )}

                  {(item.resource_type === 'document' || item.resource_type === 'other') && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                          >
                            <Download className="h-4 w-4" />
                            Mở / Tải tài liệu
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}

                        {docPreviewUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDocs((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            <Eye className="h-4 w-4" />
                            {expandedDocs[item.id] ? 'Thu gọn xem trước' : 'Xem trước tài liệu'}
                          </button>
                        )}
                      </div>

                      {docPreviewUrl && expandedDocs[item.id] && (
                        <div className="h-[520px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                          <iframe
                            src={docPreviewUrl}
                            title={item.title}
                            className="h-full w-full"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {isInteractive && item.url && (
                    <div
                      className={
                        isFullscreen
                          ? 'fixed inset-0 z-50 flex flex-col bg-slate-900 p-3 sm:p-5'
                          : 'space-y-3'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-xs font-medium ${
                            isFullscreen ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          {isFullscreen ? item.title : 'Chạy trong khung tương tác an toàn'}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setFullscreenEmbedId(isFullscreen ? null : item.id)
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {isFullscreen ? (
                              <>
                                <Minimize2 className="h-3.5 w-3.5" />
                                Thu nhỏ
                              </>
                            ) : (
                              <>
                                <Maximize2 className="h-3.5 w-3.5" />
                                Toàn màn hình
                              </>
                            )}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
                          >
                            Mở tab mới
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>

                      <div
                        className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-white ${
                          isFullscreen ? 'mt-3 flex-1' : 'h-[460px] sm:h-[540px]'
                        }`}
                      >
                        <iframe
                          src={item.url}
                          title={item.title}
                          sandbox="allow-scripts allow-same-origin allow-forms"
                          className="h-full w-full"
                        />
                      </div>
                    </div>
                  )}

                  {item.resource_type === 'quiz' && (
                    <div className="space-y-3">
                      {item.quiz_data ? (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Link
                            to={`/kiem-tra/${item.id}`}
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                          >
                            <Play className="h-4 w-4" />
                            Làm bài ngay
                          </Link>
                          {user && quizAttempts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryQuiz(item)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                              <History className="h-4 w-4" />
                              Lịch sử ({quizAttempts.length} lần)
                            </button>
                          )}
                          <span className="text-xs font-medium text-slate-500">
                            Thi trực tiếp trên web ({countQuizQuestions(item.quiz_data)} câu)
                          </span>
                        </div>
                      ) : item.url ? (
                        <>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                            >
                              Làm bài ngay
                              <ExternalLink className="h-4 w-4" />
                            </a>
                            {formEmbedUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDocs((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                              >
                                <Eye className="h-4 w-4" />
                                {expandedDocs[item.id] ? 'Ẩn khung làm bài' : 'Làm trực tiếp tại đây'}
                              </button>
                            )}
                          </div>

                          {formEmbedUrl && expandedDocs[item.id] && (
                            <div className="h-[580px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                              <iframe
                                src={formEmbedUrl}
                                title={item.title}
                                className="h-full w-full"
                              />
                            </div>
                          )}
                        </>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* 1 dòng ghi chú nguồn gốc tinh tế + nhãn AI nếu có */}
                <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
                  <span>{formatOriginLine(item)}</span>
                  {item.is_ai_assisted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200">
                      <Sparkles className="h-3 w-3 text-amber-600" />
                      Có ứng dụng AI{item.ai_tools?.trim() ? `: ${item.ai_tools.trim()}` : ''}
                    </span>
                  )}
                </footer>
              </article>
            )
          })
        )}
      </section>

      {/* Modal phóng to ảnh Sketchnote thân thiện với điện thoại */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 p-3 backdrop-blur-xs sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between gap-3 text-white">
            <p className="truncate text-sm font-semibold">{zoomImage.title}</p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))}
                aria-label="Thu nhỏ"
                className="cursor-pointer rounded-lg bg-white/10 p-2 hover:bg-white/20"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[46px] text-center text-xs font-medium">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))}
                aria-label="Phóng to"
                className="cursor-pointer rounded-lg bg-white/10 p-2 hover:bg-white/20"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                aria-label="Đóng"
                className="ml-2 cursor-pointer rounded-lg bg-white/15 p-2 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 flex-1 overflow-auto rounded-xl bg-slate-900/50 p-2">
            <img
              src={zoomImage.url}
              alt={zoomImage.title}
              style={{ width: `${zoomScale * 100}%` }}
              className="mx-auto max-w-none object-contain transition-all duration-150"
            />
          </div>
        </div>
      )}

      {subject && (
        <SubmissionFormModal
          open={submissionModalOpen}
          onClose={() => setSubmissionModalOpen(false)}
          onSubmitted={() => setContributeNotice('submitted')}
          initialContext={{
            subjectId: subject.id,
            subjectName: subject.name,
            grade: (grade === 10 || grade === 12 ? grade : 11),
            lessonId: lesson.id,
            lessonTitle: lesson.title,
          }}
        />
      )}

      <QuizAttemptsModal
        open={Boolean(historyQuiz)}
        onClose={() => setHistoryQuiz(null)}
        quizTitle={historyQuiz?.title ?? ''}
        resourceId={historyQuiz?.id ?? ''}
        attempts={historyQuiz ? (attemptsByQuizId[historyQuiz.id] ?? []) : []}
      />
    </div>
  )
}
