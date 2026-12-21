import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  History,
  LayoutGrid,
  Loader2,
  LogIn,
  RotateCcw,
  Send,
  X,
  XCircle,
} from 'lucide-react'
import { MathText } from '../components/MathText'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { ASSESSMENT_TYPE_LABELS, type Resource } from '../types/database'
import {
  gradeQuizSubmission,
  isQuestionAnswered,
  type QuizAttempt,
  type QuizGradeSummary,
  type QuizUserAnswers,
  type SingleChoiceAnswer,
  type TrueFalseKey,
} from '../types/quiz'

interface QuizResourceDetail extends Resource {
  subjects: {
    id: string
    name: string
    slug: string
  } | null
}

interface StoredQuizDraft {
  answers: QuizUserAnswers
  remainingSeconds: number | null
  elapsedSeconds: number
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatDurationReadable(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins === 0) return `${secs} giây`
  if (secs === 0) return `${mins} phút`
  return `${mins} phút ${secs} giây`
}

export function QuizTakePage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, profile, loading: authLoading, signInWithGoogle } = useAuth()

  const attemptParam = searchParams.get('attempt')

  const [resource, setResource] = useState<QuizResourceDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [answers, setAnswers] = useState<QuizUserAnswers>({})
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  const [mode, setMode] = useState<'taking' | 'review'>('taking')
  const [gradeSummary, setGradeSummary] = useState<QuizGradeSummary | null>(null)
  const [submittedTimeSpent, setSubmittedTimeSpent] = useState(0)
  const [viewingAttemptId, setViewingAttemptId] = useState<string | null>(null)
  const [viewingAttemptDate, setViewingAttemptDate] = useState<string | null>(null)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false)

  const [savingAttempt, setSavingAttempt] = useState(false)
  const [saveAttemptMessage, setSaveAttemptMessage] = useState<string | null>(null)
  const [saveAttemptError, setSaveAttemptError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState<QuizAttempt[]>([])
  const [attemptsLoading, setAttemptsLoading] = useState(false)
  const [attemptsLoadedForKey, setAttemptsLoadedForKey] = useState<string | null>(null)
  const [attemptNotFoundError, setAttemptNotFoundError] = useState<string | null>(null)

  const draftKey = id ? `quiz_draft_${id}` : null
  const autoSubmittedRef = useRef(false)
  const latestStateRef = useRef({
    answers,
    remainingSeconds,
    elapsedSeconds,
    mode,
  })

  useEffect(() => {
    latestStateRef.current = { answers, remainingSeconds, elapsedSeconds, mode }
  }, [answers, remainingSeconds, elapsedSeconds, mode])

  const loadAttempts = useCallback(async (resourceId: string, uid: string) => {
    setAttemptsLoading(true)
    const { data, error: queryError } = await supabase
      .from('quiz_attempts')
      .select('*')
      .eq('resource_id', resourceId)
      .eq('user_id', uid)
      .order('submitted_at', { ascending: false })

    if (!queryError) {
      setAttempts((data as QuizAttempt[] | null) ?? [])
    }
    setAttemptsLoadedForKey(`${resourceId}:${uid}`)
    setAttemptsLoading(false)
  }, [])

  // Tải đề kiểm tra
  useEffect(() => {
    if (!id) return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setLoading(true)
        setError(null)
        autoSubmittedRef.current = false

        const { data, error: queryError } = await supabase
          .from('resources')
          .select('*, subjects(id, name, slug)')
          .eq('id', id)
          .maybeSingle()

        if (!isMounted) return

        if (queryError) {
          setError(queryError.message)
          setResource(null)
          setLoading(false)
          return
        }

        const found = (data as unknown as QuizResourceDetail | null) ?? null
        if (!found || found.resource_type !== 'quiz' || !found.quiz_data) {
          setError('Không tìm thấy đề thi trực tiếp hợp lệ.')
          setResource(null)
          setLoading(false)
          return
        }

        setResource(found)

        const defaultRemaining = found.duration_minutes ? found.duration_minutes * 60 : null
        let restored: StoredQuizDraft | null = null
        if (draftKey) {
          try {
            const raw = window.localStorage.getItem(draftKey)
            if (raw) {
              const parsed = JSON.parse(raw) as StoredQuizDraft
              if (parsed && typeof parsed === 'object' && parsed.answers) {
                restored = parsed
              }
            }
          } catch {
            // Bỏ qua nếu bản lưu tạm bị hỏng
          }
        }

        if (restored) {
          setAnswers(restored.answers)
          setElapsedSeconds(Number(restored.elapsedSeconds) || 0)
          if (defaultRemaining !== null) {
            const rem =
              typeof restored.remainingSeconds === 'number'
                ? Math.max(0, restored.remainingSeconds)
                : defaultRemaining
            setRemainingSeconds(rem)
          } else {
            setRemainingSeconds(null)
          }
        } else {
          setAnswers({})
          setElapsedSeconds(0)
          setRemainingSeconds(defaultRemaining)
        }

        setMode('taking')
        setGradeSummary(null)
        setViewingAttemptId(null)
        setViewingAttemptDate(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : 'Không thể tải đề kiểm tra.')
        setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [id, draftKey])

  // Tải lịch sử làm bài nếu đã đăng nhập
  const uid = user?.id
  const profileStatus = profile?.status
  useEffect(() => {
    if (!id || !uid) {
      Promise.resolve().then(() => {
        setAttempts([])
        setAttemptsLoadedForKey(null)
      })
      return
    }
    void Promise.resolve().then(() => loadAttempts(id, uid))
  }, [id, uid, loadAttempts])

  // Mở thẳng chế độ xem lại bài cũ khi có ?attempt=<attempt_id>
  useEffect(() => {
    if (!attemptParam || !id || !resource?.quiz_data || authLoading) return

    if (!uid) {
      Promise.resolve().then(() => {
        setAttemptNotFoundError('Vui lòng đăng nhập Google để xem lại bài làm đã lưu.')
      })
      return
    }

    if (attemptsLoadedForKey !== `${id}:${uid}` || attemptsLoading) return

    const matched = attempts.find((a) => a.id === attemptParam)
    Promise.resolve().then(() => {
      if (matched && resource.quiz_data) {
        const summary = gradeQuizSubmission(resource.quiz_data, matched.user_answers ?? {})
        setAnswers(matched.user_answers ?? {})
        setGradeSummary(summary)
        setSubmittedTimeSpent(matched.time_spent_seconds)
        setViewingAttemptId(matched.id)
        setViewingAttemptDate(matched.submitted_at)
        setAttemptNotFoundError(null)
        setSaveAttemptMessage(null)
        setSaveAttemptError(null)
        setMode('review')
      } else {
        setAttemptNotFoundError('Không tìm thấy lượt làm bài này trong lịch sử của bạn.')
      }
    })
  }, [
    attemptParam,
    id,
    resource,
    authLoading,
    uid,
    attemptsLoadedForKey,
    attemptsLoading,
    attempts,
  ])

  // Lưu nháp vào localStorage khi đang tự làm bài (không chạy khi mở ?attempt=...)
  useEffect(() => {
    if (!draftKey || mode !== 'taking' || !resource || attemptParam) return
    try {
      const payload: StoredQuizDraft = {
        answers,
        remainingSeconds,
        elapsedSeconds,
      }
      window.localStorage.setItem(draftKey, JSON.stringify(payload))
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }, [answers, draftKey, mode, resource, attemptParam, remainingSeconds, elapsedSeconds])

  const finalizeSubmit = useCallback(
    async (answersToGrade: QuizUserAnswers, spentSeconds: number) => {
      if (!resource?.quiz_data) return

      setConfirmOpen(false)
      setMobilePaletteOpen(false)

      const summary = gradeQuizSubmission(resource.quiz_data, answersToGrade)
      setGradeSummary(summary)
      setSubmittedTimeSpent(spentSeconds)
      setViewingAttemptId(null)
      setViewingAttemptDate(null)
      setMode('review')
      setSaveAttemptMessage(null)
      setSaveAttemptError(null)

      if (draftKey) {
        try {
          window.localStorage.removeItem(draftKey)
        } catch {
          // Ignore
        }
      }

      window.scrollTo({ top: 0, behavior: 'smooth' })

      if (uid) {
        setSavingAttempt(true)
        const { data: insertedAttempt, error: insertError } = await supabase
          .from('quiz_attempts')
          .insert({
            resource_id: resource.id,
            user_id: uid,
            score: summary.score,
            correct_count: summary.correctCount,
            total_questions: summary.totalQuestions,
            time_spent_seconds: spentSeconds,
            user_answers: answersToGrade,
          })
          .select('*')
          .single()

        if (insertError) {
          setSaveAttemptError(`Không thể lưu điểm lên hệ thống: ${insertError.message}`)
        } else {
          setSaveAttemptMessage('Đã lưu kết quả làm bài vào lịch sử cá nhân.')
          if (insertedAttempt) {
            setAttempts((prev) => [insertedAttempt as QuizAttempt, ...prev])
          }
        }

        // Cập nhật tiến trình hoàn thành một cách an toàn nếu tài khoản đang active
        if (profileStatus === 'active') {
          try {
            await supabase.from('progress').upsert(
              {
                user_id: uid,
                resource_id: resource.id,
                status: 'completed',
              },
              { onConflict: 'user_id,resource_id' },
            )
          } catch {
            // Bỏ qua nếu không khớp quyền hoặc cấu trúc
          }
        }

        setSavingAttempt(false)
      }
    },
    [draftKey, profileStatus, resource, uid],
  )

  // Đồng hồ đếm ngược / tính thời gian làm bài (tạm dừng nếu đang mở ?attempt=...)
  useEffect(() => {
    if (loading || !resource || mode !== 'taking' || attemptParam) return

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)

      if (resource.duration_minutes) {
        setRemainingSeconds((prev) => {
          if (prev === null) return null
          const next = Math.max(0, prev - 1)
          if (next === 0 && !autoSubmittedRef.current) {
            autoSubmittedRef.current = true
            const snapshot = latestStateRef.current
            window.setTimeout(() => {
              void finalizeSubmit(snapshot.answers, snapshot.elapsedSeconds + 1)
            }, 0)
          }
          return next
        })
      }
    }, 1000)

    return () => window.clearInterval(interval)
  }, [loading, resource, mode, attemptParam, finalizeSubmit])

  // Danh sách phẳng các câu hỏi đánh số liên tục 1, 2, 3...
  const quizData = resource?.quiz_data
  const flatQuestions = useMemo(() => {
    if (!quizData) return []
    let globalIndex = 0
    return quizData.sections.flatMap((section, sIdx) =>
      section.questions.map((question) => {
        globalIndex += 1
        return {
          globalNumber: globalIndex,
          sectionIndex: sIdx,
          question,
        }
      }),
    )
  }, [quizData])

  const answeredCount = useMemo(() => {
    return flatQuestions.filter(({ question }) => isQuestionAnswered(question, answers)).length
  }, [flatQuestions, answers])

  const totalCount = flatQuestions.length
  const unansweredCount = totalCount - answeredCount

  function handleSelectSingleChoice(questionId: string, option: SingleChoiceAnswer) {
    if (mode !== 'taking') return
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }

  function handleSelectTrueFalse(questionId: string, subKey: TrueFalseKey, value: boolean) {
    if (mode !== 'taking') return
    setAnswers((prev) => {
      const existing =
        typeof prev[questionId] === 'object' && prev[questionId] !== null
          ? (prev[questionId] as Partial<Record<TrueFalseKey, boolean>>)
          : {}
      return {
        ...prev,
        [questionId]: {
          ...existing,
          [subKey]: value,
        },
      }
    })
  }

  function handleChangeShortAnswer(questionId: string, value: string) {
    if (mode !== 'taking') return
    setAnswers((prev) => ({ ...prev, [questionId]: value }))
  }

  function scrollToQuestion(questionId: string) {
    setMobilePaletteOpen(false)
    const el = document.getElementById(`quiz-question-${questionId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function handleRetryQuiz() {
    if (!resource) return
    autoSubmittedRef.current = false
    setAnswers({})
    setElapsedSeconds(0)
    setRemainingSeconds(resource.duration_minutes ? resource.duration_minutes * 60 : null)
    setGradeSummary(null)
    setViewingAttemptId(null)
    setViewingAttemptDate(null)
    setAttemptNotFoundError(null)
    setSaveAttemptMessage(null)
    setSaveAttemptError(null)
    setMode('taking')

    if (searchParams.has('attempt')) {
      setSearchParams({}, { replace: true })
    }

    if (draftKey) {
      try {
        window.localStorage.removeItem(draftKey)
      } catch {
        // Ignore
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleViewPastAttempt(attempt: QuizAttempt) {
    if (!resource?.quiz_data) return
    const summary = gradeQuizSubmission(resource.quiz_data, attempt.user_answers ?? {})
    setAnswers(attempt.user_answers ?? {})
    setGradeSummary(summary)
    setSubmittedTimeSpent(attempt.time_spent_seconds)
    setViewingAttemptId(attempt.id)
    setViewingAttemptDate(attempt.submitted_at)
    setAttemptNotFoundError(null)
    setSaveAttemptMessage(null)
    setSaveAttemptError(null)
    setMode('review')
    setSearchParams({ attempt: attempt.id }, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const isResolvingAttemptFromUrl =
    Boolean(attemptParam) &&
    !attemptNotFoundError &&
    mode === 'taking' &&
    (loading || authLoading || (Boolean(uid) && attemptsLoadedForKey !== `${id}:${uid}`))

  if (loading || isResolvingAttemptFromUrl) {
    return (
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-14 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        {attemptParam ? 'Đang tải bài làm đã lưu...' : 'Đang chuẩn bị phòng thi...'}
      </div>
    )
  }

  if (error || !resource || !resource.quiz_data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <p className="mt-3 text-base font-semibold text-slate-900">
            {error || 'Không thể mở đề kiểm tra này.'}
          </p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </button>
        </div>
      </div>
    )
  }

  const backToSubjectUrl = resource.subjects
    ? `/mon/${resource.subjects.slug}?tab=quiz&grade=${resource.grade}`
    : '/'

  const isLowTime = remainingSeconds !== null && remainingSeconds < 300
  const isCriticalTime = remainingSeconds !== null && remainingSeconds < 60
  const progressPercent = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0

  return (
    <div className="min-h-screen bg-slate-50 pb-20 lg:pb-12">
      {/* Thanh cố định phía trên (Sticky Header) */}
      <div className="sticky top-16 z-30 border-b border-slate-200 bg-white/95 shadow-2xs backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to={backToSubjectUrl}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Quay lại</span>
            </Link>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {resource.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                {resource.subjects && (
                  <span>
                    {resource.subjects.name} • Lớp {resource.grade}
                  </span>
                )}
                {resource.assessment_type && (
                  <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700">
                    {ASSESSMENT_TYPE_LABELS[resource.assessment_type]}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Thanh tiến độ */}
            {mode === 'taking' && (
              <div className="hidden items-center gap-2 sm:flex">
                <div className="w-28 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-700">
                  Đã làm {answeredCount}/{totalCount} câu
                </span>
              </div>
            )}

            {/* Đồng hồ đếm ngược / thời gian */}
            {mode === 'taking' && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold sm:text-sm ${
                  isCriticalTime
                    ? 'animate-pulse bg-red-100 text-red-700 ring-1 ring-red-300'
                    : isLowTime
                      ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200'
                      : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                }`}
              >
                <Clock className="h-4 w-4" />
                {remainingSeconds !== null
                  ? formatSeconds(remainingSeconds)
                  : formatSeconds(elapsedSeconds)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nội dung chính */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {attemptNotFoundError && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{attemptNotFoundError}</span>
            <div className="flex flex-wrap items-center gap-2">
              {!user && (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Đăng nhập bằng Google
                </button>
              )}
              <button
                type="button"
                onClick={handleRetryQuiz}
                className="cursor-pointer rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/50"
              >
                Làm bài mới
              </button>
            </div>
          </div>
        )}

        {/* Thẻ tổng kết kết quả khi ở chế độ Xem lại */}
        {mode === 'review' && gradeSummary && (
          <section className="mb-6 space-y-4">
            <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-xs sm:p-7">
              {viewingAttemptId && viewingAttemptDate && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-900">
                  <span>
                    Đang xem lại bài làm lúc{' '}
                    {new Date(viewingAttemptDate).toLocaleString('vi-VN')}
                  </span>
                  <button
                    type="button"
                    onClick={handleRetryQuiz}
                    className="cursor-pointer font-bold text-blue-700 underline"
                  >
                    Làm lượt mới
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                    <span className="text-xl font-extrabold leading-none">
                      {gradeSummary.score}
                    </span>
                    <span className="mt-1 text-[10px] font-medium text-blue-100">/ 10 điểm</span>
                  </div>

                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 sm:text-xl">
                      <Award className="h-5 w-5 text-blue-600" />
                      Kết quả bài làm
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                      <span>
                        Số câu đúng hoàn toàn:{' '}
                        <strong className="text-slate-900">
                          {gradeSummary.correctCount}/{gradeSummary.totalQuestions}
                        </strong>
                      </span>
                      <span>
                        Thời gian làm:{' '}
                        <strong className="text-slate-900">
                          {formatDurationReadable(submittedTimeSpent)}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRetryQuiz}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Làm lại đề này
                  </button>

                  <Link
                    to={backToSubjectUrl}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Quay lại môn học
                  </Link>
                </div>
              </div>

              {/* Thông báo lưu điểm / mời đăng nhập */}
              {!user ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:text-sm">
                  <span>Đăng nhập để lưu điểm và theo dõi lịch sử làm bài của bạn.</span>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Đăng nhập bằng Google
                  </button>
                </div>
              ) : savingAttempt ? (
                <p className="mt-4 flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  Đang lưu kết quả làm bài...
                </p>
              ) : saveAttemptError ? (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {saveAttemptError}
                </p>
              ) : saveAttemptMessage ? (
                <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {saveAttemptMessage}
                </p>
              ) : null}
            </div>

            {/* Lịch sử các lần làm bài (khi đã đăng nhập) */}
            {user && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
                  <History className="h-4 w-4 text-blue-600" />
                  Lịch sử các lần làm bài ({attempts.length})
                </h3>

                {attemptsLoading ? (
                  <p className="mt-3 text-xs text-slate-500">Đang tải lịch sử...</p>
                ) : attempts.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Chưa có lượt nộp bài nào trước đây.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Lần thi</th>
                          <th className="px-4 py-2.5">Ngày giờ nộp</th>
                          <th className="px-4 py-2.5 text-right">Điểm số</th>
                          <th className="px-4 py-2.5 text-right">Số câu đúng</th>
                          <th className="px-4 py-2.5 text-right">Thời gian làm</th>
                          <th className="px-4 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {attempts.map((att, idx) => {
                          const isSelected = viewingAttemptId === att.id
                          const attemptNumber = attempts.length - idx
                          return (
                            <tr
                              key={att.id}
                              className={isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}
                            >
                              <td className="px-4 py-3 font-semibold text-slate-900">
                                Lần {attemptNumber}
                              </td>
                              <td className="px-4 py-3 text-slate-600">
                                {new Date(att.submitted_at).toLocaleString('vi-VN')}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-blue-700">
                                {Number(att.score).toFixed(2)}/10
                              </td>
                              <td className="px-4 py-3 text-right font-medium text-slate-800">
                                {att.correct_count}/{att.total_questions}
                              </td>
                              <td className="px-4 py-3 text-right text-slate-600">
                                {formatDurationReadable(att.time_spent_seconds)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleViewPastAttempt(att)}
                                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                    isSelected
                                      ? 'bg-blue-600 text-white'
                                      : 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                                  }`}
                                >
                                  {isSelected ? 'Đang xem' : 'Xem lại bài'}
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Bố cục 2 cột (70% đề thi - 30% bảng số câu) */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Cột trái (~70%): Nội dung các phần & câu hỏi */}
          <div className="w-full space-y-6 lg:w-[70%]">
            {resource.quiz_data.sections.map((section, sIdx) => {
              const sectionItems = flatQuestions.filter((item) => item.sectionIndex === sIdx)

              return (
                <section
                  key={`${section.title}-${sIdx}`}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                      {section.title}
                    </h2>
                    {section.instruction && (
                      <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                        {section.instruction}
                      </p>
                    )}
                  </div>

                  <div className="space-y-5">
                    {sectionItems.map(({ globalNumber, question }) => {
                      const qResult =
                        mode === 'review' ? gradeSummary?.resultsById[question.id] : undefined
                      const cardBorder =
                        mode === 'review' && qResult
                          ? qResult.ratio === 1
                            ? 'border-emerald-300 bg-emerald-50/20'
                            : qResult.ratio > 0
                              ? 'border-amber-300 bg-amber-50/20'
                              : 'border-rose-300 bg-rose-50/20'
                          : 'border-slate-200 bg-slate-50/40'

                      const userVal = answers[question.id]

                      return (
                        <article
                          key={`${question.id}-${globalNumber}`}
                          id={`quiz-question-${question.id}`}
                          className={`scroll-mt-36 space-y-3.5 rounded-2xl border p-4 sm:p-5 ${cardBorder}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
                              Câu {globalNumber}
                            </span>

                            {mode === 'review' && qResult && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  qResult.ratio === 1
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : qResult.ratio > 0
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {qResult.ratio === 1 ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Đúng (+{qResult.earnedScore}đ)
                                  </>
                                ) : qResult.ratio > 0 ? (
                                  <>
                                    Đúng một phần (+{qResult.earnedScore}/{qResult.maxScore}đ)
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-3.5 w-3.5" />
                                    Chưa đúng (0đ)
                                  </>
                                )}
                              </span>
                            )}
                          </div>

                          <div className="text-sm leading-relaxed font-medium text-slate-900 sm:text-base">
                            <MathText text={question.content} />
                          </div>

                          {/* Dạng 1: Trắc nghiệm 4 lựa chọn */}
                          {question.type === 'single_choice' && (
                            <div className="grid grid-cols-1 gap-2.5">
                              {(['A', 'B', 'C', 'D'] as const).map((optKey) => {
                                const isSelected = userVal === optKey
                                const isCorrectOption = question.answer === optKey

                                let optStyle =
                                  'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40'

                                if (mode === 'taking' && isSelected) {
                                  optStyle =
                                    'border-blue-600 bg-blue-50 text-blue-950 ring-2 ring-blue-600/20'
                                } else if (mode === 'review') {
                                  if (isCorrectOption) {
                                    optStyle =
                                      'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500/30'
                                  } else if (isSelected && !isCorrectOption) {
                                    optStyle =
                                      'border-rose-400 bg-rose-50 text-rose-950 ring-1 ring-rose-400/30'
                                  } else {
                                    optStyle = 'border-slate-200 bg-white text-slate-600'
                                  }
                                }

                                return (
                                  <button
                                    key={optKey}
                                    type="button"
                                    disabled={mode !== 'taking'}
                                    onClick={() => handleSelectSingleChoice(question.id, optKey)}
                                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left text-sm transition ${
                                      mode === 'taking' ? 'cursor-pointer' : 'cursor-default'
                                    } ${optStyle}`}
                                  >
                                    <span
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                        mode === 'taking' && isSelected
                                          ? 'bg-blue-600 text-white'
                                          : mode === 'review' && isCorrectOption
                                            ? 'bg-emerald-600 text-white'
                                            : mode === 'review' && isSelected
                                              ? 'bg-rose-600 text-white'
                                              : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {optKey}
                                    </span>
                                    <span className="flex-1 pt-0.5 leading-relaxed">
                                      <MathText text={question.options[optKey]} />
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          )}

                          {/* Dạng 2: Đúng / Sai nhiều ý */}
                          {question.type === 'true_false' && (
                            <div className="space-y-2.5">
                              {question.sub_items.map((sub) => {
                                const subMap =
                                  typeof userVal === 'object' && userVal !== null
                                    ? (userVal as Partial<Record<TrueFalseKey, boolean>>)
                                    : {}
                                const chosen = subMap[sub.key]
                                const hasChosen = typeof chosen === 'boolean'
                                const isSubCorrect = hasChosen && chosen === sub.answer

                                return (
                                  <div
                                    key={sub.key}
                                    className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                                      mode === 'review'
                                        ? isSubCorrect
                                          ? 'border-emerald-300 bg-emerald-50/50'
                                          : 'border-rose-300 bg-rose-50/50'
                                        : 'border-slate-200 bg-white'
                                    }`}
                                  >
                                    <div className="text-sm text-slate-800">
                                      <strong className="mr-1.5 text-slate-900">{sub.key})</strong>
                                      <MathText text={sub.text} />
                                      {mode === 'review' && !isSubCorrect && (
                                        <span className="mt-1 block text-xs font-semibold text-emerald-700">
                                          Đáp án đúng: {sub.answer ? 'Đúng' : 'Sai'}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2">
                                      {([true, false] as const).map((boolVal) => {
                                        const selected = chosen === boolVal
                                        const label = boolVal ? 'Đúng' : 'Sai'
                                        let btnClass =
                                          'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'

                                        if (mode === 'taking' && selected) {
                                          btnClass =
                                            'border-blue-600 bg-blue-600 text-white shadow-2xs'
                                        } else if (mode === 'review') {
                                          if (sub.answer === boolVal) {
                                            btnClass =
                                              'border-emerald-600 bg-emerald-600 text-white'
                                          } else if (selected && sub.answer !== boolVal) {
                                            btnClass = 'border-rose-500 bg-rose-500 text-white'
                                          } else {
                                            btnClass =
                                              'border-slate-200 bg-white text-slate-400'
                                          }
                                        }

                                        return (
                                          <button
                                            key={label}
                                            type="button"
                                            disabled={mode !== 'taking'}
                                            onClick={() =>
                                              handleSelectTrueFalse(question.id, sub.key, boolVal)
                                            }
                                            className={`min-w-[68px] rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                              mode === 'taking'
                                                ? 'cursor-pointer'
                                                : 'cursor-default'
                                            } ${btnClass}`}
                                          >
                                            {label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}

                          {/* Dạng 3: Trả lời ngắn */}
                          {question.type === 'short_answer' && (
                            <div className="space-y-2">
                              <input
                                type="text"
                                disabled={mode !== 'taking'}
                                value={typeof userVal === 'string' ? userVal : ''}
                                onChange={(e) =>
                                  handleChangeShortAnswer(question.id, e.target.value)
                                }
                                placeholder="Nhập đáp án ngắn của bạn..."
                                className={`w-full rounded-xl border px-4 py-3 text-sm outline-none transition sm:max-w-md ${
                                  mode === 'review'
                                    ? qResult?.isFullyCorrect
                                      ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-950'
                                      : 'border-rose-400 bg-rose-50 font-semibold text-rose-950'
                                    : 'border-slate-300 bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20'
                                }`}
                              />

                              {mode === 'review' && (
                                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                                  Đáp án chuẩn:{' '}
                                  {Array.isArray(question.answer)
                                    ? question.answer.join(' | ')
                                    : question.answer}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Lời giải thích khi xem lại */}
                          {mode === 'review' && question.explanation && (
                            <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs leading-relaxed text-blue-950 sm:text-sm">
                              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                              <div>
                                <strong className="font-bold">Lời giải thích: </strong>
                                <MathText text={question.explanation} />
                              </div>
                            </div>
                          )}
                        </article>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>

          {/* Cột phải (~30%): Bảng số câu cố định trên máy tính */}
          <aside className="hidden lg:sticky lg:top-36 lg:block lg:w-[30%]">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Danh sách câu hỏi</h2>
                <span className="text-xs font-semibold text-blue-700">
                  {answeredCount}/{totalCount} đã làm
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {flatQuestions.map(({ globalNumber, question }) => {
                  const answered = isQuestionAnswered(question, answers)
                  const qRes =
                    mode === 'review' ? gradeSummary?.resultsById[question.id] : undefined

                  let cellClass = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  if (mode === 'taking' && answered) {
                    cellClass = 'border-blue-600 bg-blue-600 text-white'
                  } else if (mode === 'review' && qRes) {
                    cellClass =
                      qRes.ratio === 1
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : qRes.ratio > 0
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-rose-500 bg-rose-500 text-white'
                  }

                  return (
                    <button
                      key={question.id}
                      type="button"
                      onClick={() => scrollToQuestion(question.id)}
                      className={`h-10 cursor-pointer rounded-xl border text-xs font-bold transition ${cellClass}`}
                    >
                      {globalNumber}
                    </button>
                  )
                })}
              </div>

              {mode === 'taking' ? (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700"
                >
                  <Send className="h-4 w-4" />
                  Nộp bài
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRetryQuiz}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  Làm lại bài thi
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Nút nổi trên điện thoại để mở bảng số câu */}
      <div className="fixed right-4 bottom-4 z-30 flex items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePaletteOpen(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-xs font-bold text-white shadow-lg ring-2 ring-white"
        >
          <LayoutGrid className="h-4 w-4" />
          Câu hỏi ({answeredCount}/{totalCount})
        </button>
      </div>

      {/* Ngăn kéo bảng số câu trên điện thoại */}
      {mobilePaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full space-y-4 rounded-t-3xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Danh sách câu ({answeredCount}/{totalCount})
              </h2>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid max-h-60 grid-cols-6 gap-2 overflow-y-auto py-1">
              {flatQuestions.map(({ globalNumber, question }) => {
                const answered = isQuestionAnswered(question, answers)
                const qRes =
                  mode === 'review' ? gradeSummary?.resultsById[question.id] : undefined

                let cellClass = 'border-slate-300 bg-white text-slate-700'
                if (mode === 'taking' && answered) {
                  cellClass = 'border-blue-600 bg-blue-600 text-white'
                } else if (mode === 'review' && qRes) {
                  cellClass =
                    qRes.ratio === 1
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : qRes.ratio > 0
                        ? 'border-amber-500 bg-amber-500 text-white'
                        : 'border-rose-500 bg-rose-500 text-white'
                }

                return (
                  <button
                    key={question.id}
                    type="button"
                    onClick={() => scrollToQuestion(question.id)}
                    className={`h-10 cursor-pointer rounded-xl border text-xs font-bold ${cellClass}`}
                  >
                    {globalNumber}
                  </button>
                )
              })}
            </div>

            {mode === 'taking' && (
              <button
                type="button"
                onClick={() => {
                  setMobilePaletteOpen(false)
                  setConfirmOpen(true)
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white"
              >
                <Send className="h-4 w-4" />
                Nộp bài
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận nộp bài giao diện web (không dùng confirm mặc định) */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  unansweredCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
                }`}
              >
                {unansweredCount > 0 ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )}
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">Xác nhận nộp bài</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {unansweredCount > 0
                    ? `Bạn đã làm ${answeredCount}/${totalCount} câu, vẫn còn ${unansweredCount} câu chưa trả lời. Bạn có chắc chắn muốn nộp bài ngay không?`
                    : `Bạn đã hoàn thành tất cả ${totalCount}/${totalCount} câu hỏi. Xác nhận nộp bài để chấm điểm?`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                onClick={() => void finalizeSubmit(answers, elapsedSeconds)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Send className="h-4 w-4" />
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
