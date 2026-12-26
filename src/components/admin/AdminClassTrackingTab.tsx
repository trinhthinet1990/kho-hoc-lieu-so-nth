import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Download,
  GraduationCap,
  Loader2,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react'
import {
  FREE_STUDENT_CLASS,
  UNASSIGNED_CLASS_LABEL,
  compareClassNames,
  parseClassName,
  type Grade,
} from '../../constants/classes'
import { supabase } from '../../lib/supabase'
import { ASSESSMENT_TYPE_LABELS, type AssessmentType, type Profile, type Subject } from '../../types/database'

interface AttemptRow {
  id: string
  resource_id: string
  user_id: string
  score: number
  submitted_at: string
}

interface QuizResourceOption {
  id: string
  title: string
  subject_id: string
  grade: number
  assessment_type: AssessmentType | null
  is_published: boolean
  quiz_data: unknown | null
}

type GradeQuickFilter = 'all' | '10' | '11' | '12' | 'free'

const UNASSIGNED_KEY = '__unassigned__'

interface ClassGroup {
  key: string
  label: string
  gradeCategory: '10' | '11' | '12' | 'free' | 'unassigned'
  students: Profile[]
  totalAttempts: number
}

function resolveStudentClassGroupMeta(student: Profile): {
  key: string
  label: string
  gradeCategory: ClassGroup['gradeCategory']
} {
  const trimmed = student.class_name?.trim() || ''
  if (!trimmed) {
    return {
      key: UNASSIGNED_KEY,
      label: UNASSIGNED_CLASS_LABEL,
      gradeCategory: 'unassigned',
    }
  }

  const parsed = parseClassName(trimmed)
  if (
    student.student_type === 'free' ||
    trimmed.toLowerCase() === FREE_STUDENT_CLASS.toLowerCase()
  ) {
    return {
      key: FREE_STUDENT_CLASS,
      label: FREE_STUDENT_CLASS,
      gradeCategory: 'free',
    }
  }

  const effectiveGrade: Grade | null = student.grade ?? parsed.grade
  const gradeCategory: ClassGroup['gradeCategory'] =
    effectiveGrade === 10
      ? '10'
      : effectiveGrade === 11
        ? '11'
        : effectiveGrade === 12
          ? '12'
          : 'free'

  return {
    key: trimmed,
    label: trimmed,
    gradeCategory,
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function escapeCsvCell(value: string | number): string {
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function toSafeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function AdminClassTrackingTab() {
  const [students, setStudents] = useState<Profile[]>([])
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [allQuizzes, setAllQuizzes] = useState<QuizResourceOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [gradeQuickFilter, setGradeQuickFilter] = useState<GradeQuickFilter>('all')
  const [selectedClassKey, setSelectedClassKey] = useState<string | null>(null)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all')
  const [selectedQuizId, setSelectedQuizId] = useState<string>('all')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [profilesRes, attemptsRes, subjectsRes, quizzesRes] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, email, full_name, avatar_url, school_name, grade, class_name, student_type, role, status',
        )
        .eq('role', 'student'),
      supabase
        .from('quiz_attempts')
        .select('id, resource_id, user_id, score, submitted_at')
        .order('submitted_at', { ascending: false }),
      supabase
        .from('subjects')
        .select('id, slug, name, description, icon, sort_order, is_published')
        .order('sort_order', { ascending: true }),
      supabase
        .from('resources')
        .select('id, title, subject_id, grade, assessment_type, is_published, quiz_data')
        .eq('resource_type', 'quiz')
        .order('title', { ascending: true }),
    ])

    if (profilesRes.error || attemptsRes.error || subjectsRes.error || quizzesRes.error) {
      setError(
        profilesRes.error?.message ||
          attemptsRes.error?.message ||
          subjectsRes.error?.message ||
          quizzesRes.error?.message ||
          'Không thể tải dữ liệu theo dõi theo lớp.',
      )
      setLoading(false)
      return
    }

    setStudents((profilesRes.data as Profile[]) ?? [])
    setAttempts((attemptsRes.data as AttemptRow[]) ?? [])
    setSubjects((subjectsRes.data as Subject[]) ?? [])
    setAllQuizzes((quizzesRes.data as QuizResourceOption[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  // Bản đồ số lượt làm bài theo user_id để tính nhanh tổng lượt cho từng lớp
  const attemptCountByUser = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of attempts) {
      map.set(a.user_id, (map.get(a.user_id) ?? 0) + 1)
    }
    return map
  }, [attempts])

  // Gom nhóm học sinh theo lớp đang hoạt động (>= 1 học sinh) và sắp xếp tự nhiên
  const allClassGroups = useMemo<ClassGroup[]>(() => {
    const groupMap = new Map<string, ClassGroup>()

    for (const st of students) {
      const meta = resolveStudentClassGroupMeta(st)
      const existing = groupMap.get(meta.key)
      const stAttempts = attemptCountByUser.get(st.id) ?? 0
      if (existing) {
        existing.students.push(st)
        existing.totalAttempts += stAttempts
      } else {
        groupMap.set(meta.key, {
          key: meta.key,
          label: meta.label,
          gradeCategory: meta.gradeCategory,
          students: [st],
          totalAttempts: stAttempts,
        })
      }
    }

    const groups = Array.from(groupMap.values())
    for (const g of groups) {
      g.students.sort((a, b) => {
        const nameA = a.full_name?.trim() || a.email
        const nameB = b.full_name?.trim() || b.email
        return nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' })
      })
    }

    return groups.sort((a, b) => compareClassNames(a.label, b.label))
  }, [students, attemptCountByUser])

  const visibleClassGroups = useMemo(() => {
    if (gradeQuickFilter === 'all') return allClassGroups
    return allClassGroups.filter((g) => g.gradeCategory === gradeQuickFilter)
  }, [allClassGroups, gradeQuickFilter])

  const activeClassGroup = useMemo(() => {
    if (visibleClassGroups.length === 0) return null
    const found = visibleClassGroups.find((g) => g.key === selectedClassKey)
    return found ?? visibleClassGroups[0]
  }, [visibleClassGroups, selectedClassKey])

  // Đề kiểm tra đã xuất bản có quiz_data
  const publishedInteractiveQuizzes = useMemo(
    () => allQuizzes.filter((q) => q.is_published && q.quiz_data !== null),
    [allQuizzes],
  )

  const filteredQuizOptions = useMemo(() => {
    if (selectedSubjectId === 'all') return publishedInteractiveQuizzes
    return publishedInteractiveQuizzes.filter((q) => q.subject_id === selectedSubjectId)
  }, [publishedInteractiveQuizzes, selectedSubjectId])

  const quizSubjectMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const q of allQuizzes) {
      map.set(q.id, q.subject_id)
    }
    return map
  }, [allQuizzes])

  function handleChangeSubjectFilter(nextSubjectId: string) {
    setSelectedSubjectId(nextSubjectId)
    if (selectedQuizId !== 'all') {
      const stillValid = publishedInteractiveQuizzes.some(
        (q) => q.id === selectedQuizId && (nextSubjectId === 'all' || q.subject_id === nextSubjectId),
      )
      if (!stillValid) {
        setSelectedQuizId('all')
      }
    }
  }

  // Tính dữ liệu chi tiết cho bảng học sinh của lớp đang chọn
  const detailState = useMemo(() => {
    if (!activeClassGroup) {
      return null
    }

    const classStudents = activeClassGroup.students
    const studentIds = new Set(classStudents.map((s) => s.id))

    if (selectedQuizId === 'all') {
      const relevantAttempts = attempts.filter((a) => {
        if (!studentIds.has(a.user_id)) return false
        if (selectedSubjectId !== 'all') {
          return quizSubjectMap.get(a.resource_id) === selectedSubjectId
        }
        return true
      })

      const attemptsByStudent = new Map<string, AttemptRow[]>()
      for (const a of relevantAttempts) {
        const list = attemptsByStudent.get(a.user_id)
        if (list) list.push(a)
        else attemptsByStudent.set(a.user_id, [a])
      }

      const rows = classStudents.map((st, idx) => {
        const list = attemptsByStudent.get(st.id) ?? []
        const distinctQuizCount = new Set(list.map((a) => a.resource_id)).size
        const totalSubmits = list.length
        const avgScore =
          totalSubmits > 0
            ? list.reduce((sum, a) => sum + Number(a.score), 0) / totalSubmits
            : null
        // attempts đã sắp xếp giảm dần theo submitted_at
        const latestAt = list.length > 0 ? list[0].submitted_at : null

        return {
          stt: idx + 1,
          student: st,
          fullName: st.full_name?.trim() || st.email,
          className: activeClassGroup.label,
          distinctQuizCount,
          totalSubmits,
          avgScore,
          latestAt,
        }
      })

      const participatedCount = rows.filter((r) => r.totalSubmits > 0).length
      const totalSubmitsClass = rows.reduce((sum, r) => sum + r.totalSubmits, 0)

      return {
        mode: 'summary' as const,
        rows,
        participatedCount,
        totalStudents: rows.length,
        totalSubmitsClass,
      }
    }

    // Chế độ đối soát theo 1 đề cụ thể
    const quizAttempts = attempts.filter(
      (a) => studentIds.has(a.user_id) && a.resource_id === selectedQuizId,
    )
    const attemptsByStudent = new Map<string, AttemptRow[]>()
    for (const a of quizAttempts) {
      const list = attemptsByStudent.get(a.user_id)
      if (list) list.push(a)
      else attemptsByStudent.set(a.user_id, [a])
    }

    const rows = classStudents.map((st, idx) => {
      const list = attemptsByStudent.get(st.id) ?? []
      const hasAttempted = list.length > 0
      const highestScore = hasAttempted
        ? Math.max(...list.map((a) => Number(a.score)))
        : null
      const latestAt = hasAttempted ? list[0].submitted_at : null

      return {
        stt: idx + 1,
        student: st,
        fullName: st.full_name?.trim() || st.email,
        className: activeClassGroup.label,
        hasAttempted,
        highestScore,
        attemptCount: list.length,
        latestAt,
      }
    })

    const attemptedRows = rows.filter((r) => r.hasAttempted && r.highestScore !== null)
    const classAvg =
      attemptedRows.length > 0
        ? attemptedRows.reduce((sum, r) => sum + (r.highestScore ?? 0), 0) / attemptedRows.length
        : null

    return {
      mode: 'single_quiz' as const,
      rows,
      attemptedCount: attemptedRows.length,
      totalStudents: rows.length,
      classAvg,
    }
  }, [activeClassGroup, attempts, quizSubjectMap, selectedQuizId, selectedSubjectId])

  function handleExportCsv() {
    if (!activeClassGroup || !detailState || detailState.rows.length === 0) return

    const lines: string[] = []

    if (detailState.mode === 'summary') {
      lines.push(
        [
          'STT',
          'Họ và tên',
          'Lớp',
          'Số đề đã làm',
          'Tổng lượt nộp',
          'Điểm TB (thang 10)',
          'Lần nộp gần nhất',
        ]
          .map(escapeCsvCell)
          .join(','),
      )

      for (const r of detailState.rows) {
        lines.push(
          [
            r.stt,
            r.fullName,
            r.className,
            r.distinctQuizCount,
            r.totalSubmits,
            r.avgScore !== null ? r.avgScore.toFixed(2) : '',
            r.latestAt ? formatDateTime(r.latestAt) : 'Chưa làm',
          ]
            .map(escapeCsvCell)
            .join(','),
        )
      }
    } else {
      lines.push(
        [
          'STT',
          'Họ và tên',
          'Lớp',
          'Trạng thái',
          'Điểm cao nhất',
          'Số lần làm',
          'Thời gian nộp gần nhất',
        ]
          .map(escapeCsvCell)
          .join(','),
      )

      for (const r of detailState.rows) {
        lines.push(
          [
            r.stt,
            r.fullName,
            r.className,
            r.hasAttempted ? 'Đã làm' : 'Chưa làm',
            r.highestScore !== null ? r.highestScore.toFixed(2) : '',
            r.attemptCount,
            r.latestAt ? formatDateTime(r.latestAt) : '',
          ]
            .map(escapeCsvCell)
            .join(','),
        )
      }
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)

    const today = new Date().toISOString().slice(0, 10)
    const classSlug = toSafeSlug(activeClassGroup.label) || 'lop'
    const selectedQuiz =
      selectedQuizId !== 'all'
        ? publishedInteractiveQuizzes.find((q) => q.id === selectedQuizId)
        : null
    const suffix = selectedQuiz ? `-${toSafeSlug(selectedQuiz.title) || 'de-kiem-tra'}` : ''

    const link = document.createElement('a')
    link.href = url
    link.download = `theo-doi-${classSlug}${suffix}-${today}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Theo dõi theo lớp</h2>
          <p className="text-sm text-slate-600">
            Thống kê sĩ số, tổng hợp lượt làm bài và đối soát kết quả theo từng đề kiểm tra cho mỗi
            lớp.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới dữ liệu
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tổng hợp dữ liệu các lớp...
        </div>
      ) : allClassGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
          Chưa có tài khoản học sinh nào đăng ký trên hệ thống.
        </div>
      ) : (
        <>
          {/* PHẦN 1: DANH SÁCH CÁC LỚP ĐANG HOẠT ĐỘNG */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                1. Danh sách các lớp đang hoạt động ({visibleClassGroups.length} lớp)
              </h3>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: '10', label: 'Khối 10' },
                    { key: '11', label: 'Khối 11' },
                    { key: '12', label: 'Khối 12' },
                    { key: 'free', label: 'Tự do' },
                  ] as const
                ).map((item) => {
                  const active = gradeQuickFilter === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setGradeQuickFilter(item.key)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {visibleClassGroups.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Không có lớp nào có học sinh đăng ký trong nhóm đã chọn.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {visibleClassGroups.map((group) => {
                  const selected = activeClassGroup?.key === group.key
                  return (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => setSelectedClassKey(group.key)}
                      className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-200 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900">
                          <GraduationCap
                            className={`h-4 w-4 ${selected ? 'text-blue-600' : 'text-slate-400'}`}
                          />
                          {group.label}
                        </span>
                        {selected && (
                          <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Đang xem
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          Sĩ số: <strong className="text-slate-900">{group.students.length}</strong>
                        </span>
                        <span>
                          Lượt làm: <strong className="text-blue-700">{group.totalAttempts}</strong>
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* PHẦN 2: BẢNG CHI TIẾT HỌC SINH CỦA LỚP ĐANG CHỌN */}
          {activeClassGroup && detailState && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    2. Chi tiết học sinh — {activeClassGroup.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {detailState.mode === 'summary' ? (
                      <>
                        Sĩ số: <strong>{detailState.totalStudents}</strong> học sinh — Đã làm bài:{' '}
                        <strong>
                          {detailState.participatedCount}/{detailState.totalStudents}
                        </strong>{' '}
                        học sinh — Tổng lượt nộp: <strong>{detailState.totalSubmitsClass}</strong>{' '}
                        lượt
                      </>
                    ) : (
                      <>
                        Đã làm:{' '}
                        <strong className="text-blue-700">
                          {detailState.attemptedCount}/{detailState.totalStudents}
                        </strong>{' '}
                        học sinh — Điểm TB lớp:{' '}
                        <strong className="text-blue-700">
                          {detailState.classAvg !== null
                            ? detailState.classAvg.toFixed(2)
                            : 'Chưa có bài nộp'}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => handleChangeSubjectFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="all">Tất cả môn học</option>
                    {subjects.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedQuizId}
                    onChange={(e) => setSelectedQuizId(e.target.value)}
                    className="max-w-[280px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="all">Tất cả đề kiểm tra</option>
                    {filteredQuizOptions.map((quiz) => (
                      <option key={quiz.id} value={quiz.id}>
                        {quiz.title} (Lớp {quiz.grade}
                        {quiz.assessment_type
                          ? ` • ${ASSESSMENT_TYPE_LABELS[quiz.assessment_type]}`
                          : ''}
                        )
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={detailState.rows.length === 0}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    Xuất danh sách (.csv)
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
                {detailState.mode === 'summary' ? (
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-3">STT</th>
                        <th className="px-4 py-3">Họ và tên</th>
                        <th className="px-4 py-3">Lớp</th>
                        <th className="px-4 py-3">Số đề đã làm</th>
                        <th className="px-4 py-3">Tổng lượt nộp</th>
                        <th className="px-4 py-3">Điểm TB (thang 10)</th>
                        <th className="px-4 py-3">Lần nộp gần nhất</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailState.rows.map((row) => (
                        <tr key={row.student.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-slate-500">{row.stt}</td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{row.fullName}</p>
                            {row.student.full_name?.trim() && (
                              <p className="text-xs text-slate-500">{row.student.email}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                              {row.className}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {row.distinctQuizCount}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{row.totalSubmits}</td>
                          <td className="px-4 py-3 font-bold text-blue-700">
                            {row.avgScore !== null ? row.avgScore.toFixed(2) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                            {row.latestAt ? formatDateTime(row.latestAt) : 'Chưa làm'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-3">STT</th>
                        <th className="px-4 py-3">Họ và tên</th>
                        <th className="px-4 py-3">Lớp</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3">Điểm cao nhất</th>
                        <th className="px-4 py-3">Số lần làm</th>
                        <th className="px-4 py-3">Thời gian nộp gần nhất</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailState.rows.map((row) => (
                        <tr key={row.student.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-slate-500">{row.stt}</td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{row.fullName}</p>
                            {row.student.full_name?.trim() && (
                              <p className="text-xs text-slate-500">{row.student.email}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                              {row.className}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {row.hasAttempted ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Đã làm
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                                <XCircle className="h-3.5 w-3.5" />
                                Chưa làm
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold text-blue-700">
                            {row.highestScore !== null ? row.highestScore.toFixed(2) : '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{row.attemptCount}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                            {row.latestAt ? formatDateTime(row.latestAt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
