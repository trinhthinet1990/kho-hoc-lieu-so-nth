import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FolderOpen,
  HelpCircle,
  History,
  Loader2,
  Play,
} from 'lucide-react'
import { QuizAttemptsModal } from '../components/QuizAttemptsModal'
import { useAuth } from '../contexts/AuthContext'
import { getSubjectIconMeta, SubjectIcon } from '../lib/icons'
import { supabase } from '../lib/supabase'
import { countQuizQuestions, type QuizAttempt } from '../types/quiz'
import {
  ASSESSMENT_TYPE_LABELS,
  GRADE_OPTIONS,
  type AssessmentType,
  type Lesson,
  type Resource,
  type Subject,
  type Topic,
} from '../types/database'

interface TopicWithLessons extends Topic {
  lessons: Lesson[]
}

export function SubjectPage() {
  const { slug } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()

  const initialGradeParam = Number(searchParams.get('grade'))
  const initialGrade: 10 | 11 | 12 =
    initialGradeParam === 10 || initialGradeParam === 12 ? initialGradeParam : 11
  const initialTab = searchParams.get('tab') === 'quiz' ? 'quiz' : 'lessons'

  const [subject, setSubject] = useState<Subject | null>(null)
  const [subjectLoading, setSubjectLoading] = useState(true)
  const [subjectError, setSubjectError] = useState<string | null>(null)

  const [grade, setGrade] = useState<10 | 11 | 12>(initialGrade)
  const [activeTab, setActiveTab] = useState<'lessons' | 'quiz'>(initialTab)

  const [topics, setTopics] = useState<TopicWithLessons[]>([])
  const [topicsLoading, setTopicsLoading] = useState(false)

  const [quizzes, setQuizzes] = useState<Resource[]>([])
  const [quizzesLoading, setQuizzesLoading] = useState(false)
  const [attemptsByQuizId, setAttemptsByQuizId] = useState<Record<string, QuizAttempt[]>>({})
  const [historyQuiz, setHistoryQuiz] = useState<Resource | null>(null)
  const [semesterFilter, setSemesterFilter] = useState<'all' | '1' | '2'>('all')
  const [assessmentFilter, setAssessmentFilter] = useState<'all' | AssessmentType>('all')

  useEffect(() => {
    if (!slug) return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setSubjectLoading(true)
        setSubjectError(null)

        const { data, error } = await supabase
          .from('subjects')
          .select('id, slug, name, description, icon, sort_order, is_published')
          .eq('slug', slug)
          .maybeSingle()

        if (!isMounted) return
        if (error) {
          setSubjectError(error.message)
          setSubject(null)
        } else {
          setSubject((data as Subject | null) ?? null)
        }
        setSubjectLoading(false)
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setSubjectError(err instanceof Error ? err.message : 'Không thể tải môn học.')
        setSubjectLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [slug])

  useEffect(() => {
    if (!subject?.id) return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setTopicsLoading(true)
        setQuizzesLoading(true)

        const [topicsRes, quizzesRes] = await Promise.all([
          supabase
            .from('topics')
            .select(
              'id, subject_id, grade, slug, title, description, sort_order, is_published, lessons(id, topic_id, slug, title, summary, sort_order, is_published)',
            )
            .eq('subject_id', subject.id)
            .eq('grade', grade)
            .eq('is_published', true)
            .order('sort_order', { ascending: true }),
          supabase
            .from('resources')
            .select('*')
            .eq('subject_id', subject.id)
            .eq('grade', grade)
            .eq('resource_type', 'quiz')
            .eq('is_published', true)
            .order('sort_order', { ascending: true }),
        ])

        if (!isMounted) return

        const rawTopics = (topicsRes.data as TopicWithLessons[] | null) ?? []
        const cleanedTopics = rawTopics.map((topic) => ({
          ...topic,
          lessons: (topic.lessons ?? [])
            .filter((lesson) => lesson.is_published)
            .sort((a, b) => a.sort_order - b.sort_order),
        }))

        setTopics(cleanedTopics)
        setQuizzes((quizzesRes.data as Resource[] | null) ?? [])
        setTopicsLoading(false)
        setQuizzesLoading(false)
      })
      .catch(() => {
        if (!isMounted) return
        setTopicsLoading(false)
        setQuizzesLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [subject?.id, grade])

  const uid = user?.id
  useEffect(() => {
    if (!uid) {
      Promise.resolve().then(() => setAttemptsByQuizId({}))
      return
    }
    const directQuizIds = quizzes.filter((q) => Boolean(q.quiz_data)).map((q) => q.id)
    if (directQuizIds.length === 0) return

    let isMounted = true
    Promise.resolve()
      .then(async () => {
        const { data } = await supabase
          .from('quiz_attempts')
          .select('*')
          .eq('user_id', uid)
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
        // Bỏ qua nếu không đọc được lịch sử làm bài
      })

    return () => {
      isMounted = false
    }
  }, [uid, quizzes])

  function handleSelectGrade(nextGrade: 10 | 11 | 12) {
    setGrade(nextGrade)
    const next = new URLSearchParams(searchParams)
    next.set('grade', String(nextGrade))
    setSearchParams(next, { replace: true })
  }

  function handleSelectTab(nextTab: 'lessons' | 'quiz') {
    setActiveTab(nextTab)
    const next = new URLSearchParams(searchParams)
    next.set('tab', nextTab)
    setSearchParams(next, { replace: true })
  }

  const filteredQuizzes = quizzes.filter((q) => {
    if (semesterFilter !== 'all' && String(q.semester ?? '') !== semesterFilter) {
      return false
    }
    if (assessmentFilter !== 'all' && q.assessment_type !== assessmentFilter) {
      return false
    }
    return true
  })

  if (subjectLoading) {
    return (
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-12 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Đang tải thông tin môn học...
      </div>
    )
  }

  if (subjectError || !subject) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-semibold text-slate-900">
            {subjectError ? `Đã có lỗi: ${subjectError}` : 'Không tìm thấy môn học này.'}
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

  const iconMeta = getSubjectIconMeta(subject.icon)

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500 sm:text-sm">
        <Link to="/" className="hover:text-blue-600">
          Trang chủ
        </Link>
        <ChevronRight className="h-4 w-4" />
        <span className="font-medium text-slate-900">{subject.name}</span>
      </div>

      {/* Subject Header & Grade Filter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconMeta.bgClass}`}
            >
              <SubjectIcon icon={subject.icon} className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{subject.name}</h1>
              {subject.description && (
                <p className="mt-1 text-sm text-slate-600">{subject.description}</p>
              )}
            </div>
          </div>

          {/* Bộ lọc Khối lớp */}
          <div className="flex items-center gap-1.5 self-start rounded-xl bg-slate-100 p-1 sm:self-auto">
            {GRADE_OPTIONS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleSelectGrade(g)}
                className={`cursor-pointer rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  grade === g
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lớp {g}
              </button>
            ))}
          </div>
        </div>

        {/* 2 Tab chính */}
        <div className="mt-6 flex gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => handleSelectTab('lessons')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'lessons'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Chương trình &amp; Bài học
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('quiz')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'quiz'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            Ôn tập &amp; Kiểm tra
          </button>
        </div>
      </section>

      {/* Nội dung Tab 1: Chương trình & Bài học */}
      {activeTab === 'lessons' && (
        <section className="space-y-4">
          {topicsLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              Đang tải chương trình lớp {grade}...
            </div>
          ) : topics.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <FolderOpen className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Chưa có chủ đề hoặc bài học nào được xuất bản cho môn {subject.name} — Lớp {grade}.
              </p>
            </div>
          ) : (
            topics.map((topic, index) => (
              <div
                key={topic.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
                  <p className="text-xs font-semibold tracking-wide text-blue-600 uppercase">
                    Chủ đề {index + 1} • Lớp {grade}
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900 sm:text-lg">
                    {topic.title}
                  </h2>
                  {topic.description && (
                    <p className="mt-1 text-sm text-slate-600">{topic.description}</p>
                  )}
                </div>

                {topic.lessons.length === 0 ? (
                  <p className="px-5 py-4 text-sm text-slate-500">
                    Chưa có bài học nào được xuất bản trong chủ đề này.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {topic.lessons.map((lesson) => (
                      <li key={lesson.id}>
                        <Link
                          to={`/bai-hoc/${lesson.id}`}
                          className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-blue-50/40"
                        >
                          <div className="min-w-0">
                            <h3 className="font-semibold text-slate-900">{lesson.title}</h3>
                            {lesson.summary && (
                              <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                                {lesson.summary}
                              </p>
                            )}
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                            Xem bài
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* Nội dung Tab 2: Ôn tập & Kiểm tra */}
      {activeTab === 'quiz' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <label htmlFor="semester-filter" className="text-xs font-semibold text-slate-600">
                Học kì:
              </label>
              <select
                id="semester-filter"
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value as 'all' | '1' | '2')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="all">Tất cả học kì</option>
                <option value="1">Học kì 1</option>
                <option value="2">Học kì 2</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="assessment-filter" className="text-xs font-semibold text-slate-600">
                Loại đề:
              </label>
              <select
                id="assessment-filter"
                value={assessmentFilter}
                onChange={(e) =>
                  setAssessmentFilter(e.target.value as 'all' | AssessmentType)
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="all">Tất cả loại đề</option>
                {(Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]).map((key) => (
                  <option key={key} value={key}>
                    {ASSESSMENT_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {quizzesLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              Đang tải danh sách bài kiểm tra...
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <ClipboardCheck className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Chưa có bài ôn tập / kiểm tra phù hợp bộ lọc cho môn {subject.name} — Lớp {grade}.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredQuizzes.map((quiz) => {
                const quizAttempts = attemptsByQuizId[quiz.id] ?? []
                const bestScore =
                  quizAttempts.length > 0
                    ? Math.max(...quizAttempts.map((a) => Number(a.score)))
                    : null

                return (
                  <article
                    key={quiz.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {quiz.assessment_type && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                            {ASSESSMENT_TYPE_LABELS[quiz.assessment_type]}
                          </span>
                        )}
                        {quiz.semester && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            Học kì {quiz.semester}
                          </span>
                        )}
                        {quiz.duration_minutes && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            <Clock className="h-3.5 w-3.5" />
                            {quiz.duration_minutes} phút
                          </span>
                        )}
                        {quiz.quiz_data && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
                            <HelpCircle className="h-3.5 w-3.5" />
                            {countQuizQuestions(quiz.quiz_data)} câu
                          </span>
                        )}
                        {user && quiz.quiz_data && bestScore !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <Award className="h-3.5 w-3.5" />
                            Điểm cao nhất: {bestScore.toFixed(2)}/10
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 text-base font-bold text-slate-900">{quiz.title}</h3>
                      {quiz.description && (
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      {quiz.quiz_data ? (
                        <>
                          <Link
                            to={`/kiem-tra/${quiz.id}`}
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                          >
                            <Play className="h-4 w-4" />
                            Làm bài ngay
                          </Link>

                          {user && quizAttempts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryQuiz(quiz)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                              <History className="h-4 w-4" />
                              Lịch sử ({quizAttempts.length} lần)
                            </button>
                          )}
                        </>
                      ) : quiz.url ? (
                        <a
                          href={quiz.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                          Làm bài ngay
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      ) : null}

                      {quiz.lesson_id && (
                        <Link
                          to={`/bai-hoc/${quiz.lesson_id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Xem trong bài học
                        </Link>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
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
