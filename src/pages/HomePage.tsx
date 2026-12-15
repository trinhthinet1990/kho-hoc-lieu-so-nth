import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  FileText,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useSubjects } from '../contexts/SubjectsContext'
import { getSubjectIconMeta, SubjectIcon } from '../lib/icons'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { RESOURCE_TYPE_LABELS, type ResourceType } from '../types/database'

interface SearchLessonResult {
  id: string
  title: string
  summary: string | null
  topics: {
    grade: number
    title: string
    subjects: {
      name: string
      slug: string
    } | null
  } | null
}

interface SearchResourceResult {
  id: string
  title: string
  resource_type: ResourceType
  grade: number
  lesson_id: string | null
  subjects: {
    name: string
    slug: string
  } | null
}

export function HomePage() {
  const { subjects, loading: subjectsLoading, error: subjectsError } = useSubjects()

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [lessonResults, setLessonResults] = useState<SearchLessonResult[]>([])
  const [resourceResults, setResourceResults] = useState<SearchResourceResult[]>([])

  const trimmedQuery = query.trim()

  useEffect(() => {
    if (!isSupabaseConfigured || trimmedQuery.length < 2) {
      return
    }

    let isMounted = true
    const timer = window.setTimeout(async () => {
      setSearching(true)
      setSearchError(null)
      const pattern = `%${trimmedQuery}%`

      const [lessonsRes, resourcesRes] = await Promise.all([
        supabase
          .from('lessons')
          .select('id, title, summary, topics(grade, title, subjects(name, slug))')
          .eq('is_published', true)
          .ilike('title', pattern)
          .limit(6),
        supabase
          .from('resources')
          .select('id, title, resource_type, grade, lesson_id, subjects(name, slug)')
          .eq('is_published', true)
          .ilike('title', pattern)
          .limit(8),
      ])

      if (!isMounted) return

      if (lessonsRes.error || resourcesRes.error) {
        setSearchError(lessonsRes.error?.message || resourcesRes.error?.message || 'Lỗi tìm kiếm.')
        setLessonResults([])
        setResourceResults([])
      } else {
        setLessonResults((lessonsRes.data as unknown as SearchLessonResult[]) ?? [])
        setResourceResults((resourcesRes.data as unknown as SearchResourceResult[]) ?? [])
      }
      setSearching(false)
    }, 280)

    return () => {
      isMounted = false
      window.clearTimeout(timer)
    }
  }, [trimmedQuery])

  const hasResults = lessonResults.length > 0 || resourceResults.length > 0

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-10">
      {/* Banner giới thiệu */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 px-6 py-8 text-white shadow-sm sm:px-10 sm:py-12">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-50 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Học liệu mở đa môn &amp; Tự học cùng AI
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">
            Kho Học Liệu Số Đa Môn dành cho Học sinh THPT
          </h1>
          <p className="text-sm leading-relaxed text-blue-100 sm:text-base">
            Tổng hợp sketchnote, video bài giảng, phiếu học tập, mô phỏng tương tác và đề kiểm tra
            theo từng bài học; kết hợp quy trình 6 bước ứng dụng AI giúp học sinh tự học chủ động,
            hiệu quả và trung thực.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/huong-dan-ai"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-xs transition hover:bg-blue-50"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              Xem hướng dẫn dùng AI
            </Link>
          </div>
        </div>
      </section>

      {/* Ô tìm kiếm nhanh */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              const val = e.target.value
              setQuery(val)
              if (val.trim().length < 2) {
                setLessonResults([])
                setResourceResults([])
                setSearchError(null)
                setSearching(false)
              }
            }}
            placeholder="Tìm nhanh theo tên bài học hoặc tên học liệu (nhập từ 2 ký tự)..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pr-11 pl-12 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setLessonResults([])
                setResourceResults([])
                setSearchError(null)
              }}
              aria-label="Xóa từ khóa"
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {trimmedQuery.length >= 2 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {searching ? (
              <div className="flex items-center gap-2 py-3 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                Đang tìm kiếm học liệu...
              </div>
            ) : searchError ? (
              <p className="text-sm text-red-600">Không thể tìm kiếm: {searchError}</p>
            ) : !hasResults ? (
              <p className="py-2 text-sm text-slate-500">
                Không tìm thấy bài học hay học liệu nào khớp với &ldquo;{trimmedQuery}&rdquo;.
              </p>
            ) : (
              <div className="space-y-4">
                {lessonResults.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Bài học ({lessonResults.length})
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {lessonResults.map((lesson) => (
                        <Link
                          key={lesson.id}
                          to={`/bai-hoc/${lesson.id}`}
                          className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {lesson.title}
                            </p>
                            {lesson.topics && (
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {lesson.topics.subjects?.name ?? 'Môn học'} • Lớp{' '}
                                {lesson.topics.grade} • {lesson.topics.title}
                              </p>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {resourceResults.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Học liệu ({resourceResults.length})
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {resourceResults.map((item) => {
                        const targetUrl = item.lesson_id
                          ? `/bai-hoc/${item.lesson_id}`
                          : `/mon/${item.subjects?.slug ?? ''}?tab=quiz&grade=${item.grade}`
                        return (
                          <Link
                            key={item.id}
                            to={targetUrl}
                            className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-blue-300 hover:bg-blue-50/40"
                          >
                            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {item.title}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {RESOURCE_TYPE_LABELS[item.resource_type]} •{' '}
                                {item.subjects?.name ?? 'Môn học'} • Lớp {item.grade}
                              </p>
                            </div>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Lưới thẻ Môn học đọc động từ Supabase */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Khám phá theo Môn học</h2>
            <p className="mt-1 text-sm text-slate-600">
              Chọn môn học để xem chương trình theo khối lớp, bài học và đề ôn tập kiểm tra.
            </p>
          </div>
        </div>

        {subjectsLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            Đang tải danh sách môn học...
          </div>
        ) : subjectsError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Không tải được danh sách môn học: {subjectsError}
          </div>
        ) : subjects.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Chưa có môn học nào được xuất bản.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {subjects.map((subject) => {
              const iconMeta = getSubjectIconMeta(subject.icon)
              return (
                <Link
                  key={subject.id}
                  to={`/mon/${subject.slug}`}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${iconMeta.bgClass}`}
                    >
                      <SubjectIcon icon={subject.icon} className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-blue-700">
                      {subject.name}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-slate-600">
                      {subject.description || 'Học liệu số và bài tập ôn luyện theo từng chủ đề.'}
                    </p>
                  </div>

                  <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600">
                    Vào học ngay
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
