import { useEffect, useRef, useState } from 'react'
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
import { SubjectIcon } from '../lib/icons'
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

interface SubjectCardTheme {
  headerGradient: string
  buttonClass: string
  tagClass: string
  tags: string[]
  imageSrc?: string
}

const SUBJECT_CARD_THEMES: Record<string, SubjectCardTheme> = {
  'vat-li': {
    headerGradient: 'from-blue-500 to-sky-400',
    buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    tagClass: 'bg-blue-50 text-blue-700',
    tags: ['Sketchnote', 'Mô phỏng', 'Kiểm tra'],
    imageSrc: '/images/subj-vatli.png',
  },
  'lich-su': {
    headerGradient: 'from-amber-500 to-yellow-400',
    buttonClass: 'bg-amber-500 hover:bg-amber-600 text-white',
    tagClass: 'bg-amber-50 text-amber-800',
    tags: ['Tư liệu', 'Trò chơi', 'Kiểm tra'],
    imageSrc: '/images/subj-lichsu.png',
  },
  'tieng-anh': {
    headerGradient: 'from-emerald-500 to-teal-400',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    tagClass: 'bg-emerald-50 text-emerald-700',
    tags: ['Tương tác', 'Game từ vựng'],
    imageSrc: '/images/subj-tienganh.png',
  },
  'tin-hoc': {
    headerGradient: 'from-violet-600 to-purple-500',
    buttonClass: 'bg-violet-600 hover:bg-violet-700 text-white',
    tagClass: 'bg-violet-50 text-violet-700',
    tags: ['Video', 'Thuật toán', 'Kiểm tra'],
    imageSrc: '/images/subj-tinhoc.png',
  },
  'toan-hoc': {
    headerGradient: 'from-rose-500 to-pink-400',
    buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    tagClass: 'bg-rose-50 text-rose-700',
    tags: ['Chủ đề', 'Ôn luyện'],
    imageSrc: '/images/subj-toanhoc.png',
  },
}

const DEFAULT_SUBJECT_THEME: SubjectCardTheme = {
  headerGradient: 'from-cyan-500 to-blue-500',
  buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
  tagClass: 'bg-blue-50 text-blue-700',
  tags: ['Bài học', 'Học liệu số', 'Ôn tập'],
}

const QUICK_SEARCH_CHIPS = [
  { label: 'Tất cả', keyword: '' },
  { label: 'Sketchnote', keyword: 'Sketchnote' },
  { label: 'Video bài giảng', keyword: 'Video' },
  { label: 'Phiếu học tập', keyword: 'Phiếu' },
  { label: 'Mô phỏng & Game', keyword: 'Mô phỏng' },
  { label: 'Đề kiểm tra', keyword: 'Kiểm tra' },
]

export function HomePage() {
  const { subjects, loading: subjectsLoading, error: subjectsError } = useSubjects()

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [lessonResults, setLessonResults] = useState<SearchLessonResult[]>([])
  const [resourceResults, setResourceResults] = useState<SearchResourceResult[]>([])
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const searchInputRef = useRef<HTMLInputElement>(null)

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

  function handleApplyQuickKeyword(keyword: string) {
    setQuery(keyword)
    if (keyword.trim().length < 2) {
      setLessonResults([])
      setResourceResults([])
      setSearchError(null)
      setSearching(false)
    }
    searchInputRef.current?.focus()
  }

  function scrollToSubjects() {
    const el = document.getElementById('explore-subjects')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Hero Banner với ảnh thật tách nền */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white shadow-xl">
        {/* Họa tiết đường cong & ánh sáng tròn mờ tạo chiều sâu */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 left-1/3 h-80 w-80 rounded-full bg-cyan-300/15 blur-3xl"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 160"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full text-white/10"
        >
          <path
            fill="currentColor"
            d="M0,96 C260,160 540,20 840,96 C1000,136 1120,120 1200,88 L1200,160 L0,160 Z"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 items-center px-6 pt-8 md:px-10 lg:grid-cols-12">
          {/* Cột trái: Thông điệp & CTA */}
          <div className="space-y-4 pb-10 lg:col-span-7 lg:pb-12">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-medium text-blue-50 backdrop-blur-md">
              <span>✨ Học liệu mở đa môn &amp; Tự học cùng AI</span>
            </div>

            <h1 className="text-2xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-[40px]">
              Kho Học Liệu Số Đa Môn dành cho Học sinh THPT
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Tổng hợp sketchnote, video bài giảng, phiếu học tập, mô phỏng tương tác và đề kiểm tra
              theo từng bài học; kết hợp quy trình 6 bước ứng dụng AI giúp học sinh tự học chủ động,
              hiệu quả và trung thực.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/huong-dan-ai"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-900 shadow-md transition hover:bg-amber-300"
              >
                <span>✨ Xem hướng dẫn dùng AI</span>
              </Link>

              <button
                type="button"
                onClick={scrollToSubjects}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
              >
                <span>Khám phá môn học ↓</span>
              </button>
            </div>
          </div>

          {/* Cột phải: Ảnh thật tách nền sát mép dưới */}
          <div className="relative hidden items-end justify-center self-end lg:col-span-5 lg:flex">
            <span className="absolute top-6 right-2 z-20 rounded-2xl border border-white/30 bg-white/20 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md">
              🚀 6 bước tự học AI
            </span>

            <span className="absolute bottom-12 left-0 z-20 rounded-2xl border border-white/30 bg-white/20 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md">
              📚 Đa môn THPT
            </span>

            <img
              src="/images/hero-co-net-trinh.png"
              alt="Cô Nết Trịnh - Kho Học Liệu Số THPT"
              className="w-full max-w-[340px] object-contain drop-shadow-[0_12px_28px_rgba(15,23,42,0.28)] select-none"
            />
          </div>
        </div>
      </section>

      {/* Thanh tìm kiếm nổi chồng nhẹ lên mép dưới Banner */}
      <section className="relative z-20 mx-auto -mt-7 max-w-3xl space-y-3">
        <div className="rounded-2xl border border-blue-100 bg-white p-2.5 shadow-lg">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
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
                className="w-full rounded-xl bg-transparent py-2.5 pr-9 pl-11 text-sm text-slate-900 outline-none placeholder:text-slate-400 sm:text-base"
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
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => searchInputRef.current?.focus()}
              className="shrink-0 cursor-pointer rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 sm:px-5"
            >
              Tìm kiếm
            </button>
          </div>

          {/* Hàng nhãn gợi ý gọn nhẹ */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-1 pt-2.5">
            {QUICK_SEARCH_CHIPS.map((chip) => {
              const isSelected =
                chip.keyword === ''
                  ? trimmedQuery === ''
                  : trimmedQuery.toLowerCase() === chip.keyword.toLowerCase()

              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleApplyQuickKeyword(chip.keyword)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Kết quả tìm kiếm giữ nguyên logic cũ */}
        {trimmedQuery.length >= 2 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-md">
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

      {/* Khu vực Khám phá theo Môn học (Lưới 3 cột x 2 hàng cân đối) */}
      <section id="explore-subjects" className="mt-12 scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              ✨ Khám phá theo Môn học
            </h2>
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
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {subjects.map((subject) => {
              const theme = SUBJECT_CARD_THEMES[subject.slug] ?? DEFAULT_SUBJECT_THEME
              return (
                <Link
                  key={subject.id}
                  to={`/mon/${subject.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl"
                >
                  {/* Header màu gradient kèm ảnh minh họa môn học */}
                  <div
                    className={`relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-r ${theme.headerGradient}`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-8 -right-8 h-32 w-32 rounded-full bg-white/15"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-10 left-10 h-24 w-24 rounded-full bg-white/10"
                    />
                    {theme.imageSrc && !failedImages[subject.slug] ? (
                      <img
                        src={theme.imageSrc}
                        alt={`Minh họa môn ${subject.name}`}
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [subject.slug]: true }))
                        }
                        className="relative z-10 h-[85%] w-auto max-w-[90%] object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-105 select-none"
                      />
                    ) : (
                      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 shadow-sm backdrop-blur-md">
                        <SubjectIcon icon={subject.icon} className="h-8 w-8 !text-white" />
                      </div>
                    )}
                  </div>

                  {/* Nội dung thẻ môn học */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700">
                        {subject.name}
                      </h3>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {theme.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${theme.tagClass}`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                        {subject.description || 'Học liệu số và bài tập ôn luyện theo từng chủ đề.'}
                      </p>
                    </div>

                    <div className="mt-5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold shadow-2xs transition ${theme.buttonClass}`}
                      >
                        Vào học ngay
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}

            {/* Thẻ thứ 6 cố định: Tự học cùng AI (6 bước) */}
            <Link
              to="/huong-dan-ai"
              className="group relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/10 blur-xl"
              />

              <div className="relative z-10 flex h-36 items-center justify-center overflow-hidden bg-white/5">
                {!failedImages['ai-6-buoc'] ? (
                  <img
                    src="/images/subj-ai6buoc.png"
                    alt="Minh họa Tự học cùng AI (6 bước)"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, 'ai-6-buoc': true }))
                    }
                    className="h-[85%] w-auto max-w-[90%] object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-105 select-none"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 backdrop-blur-md">
                    <Sparkles className="h-8 w-8 text-amber-300" />
                  </div>
                )}
              </div>

              <div className="relative z-10 flex flex-1 flex-col justify-between p-5">
                <div>
                  <h3 className="text-lg font-bold text-white">Tự học cùng AI (6 bước)</h3>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                      Quy trình AI
                    </span>
                    <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                      6 bước tự học
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-blue-50">
                    Quy trình 6 bước ứng dụng AI giúp học sinh tự học chủ động, hiệu quả và trung thực.
                  </p>
                </div>

                <div className="mt-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-blue-700 shadow-sm transition group-hover:bg-amber-300 group-hover:text-slate-900">
                    ✨ Xem hướng dẫn
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
