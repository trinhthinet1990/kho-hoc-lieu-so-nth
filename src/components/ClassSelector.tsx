import { CheckCircle2, GraduationCap, UserRound } from 'lucide-react'
import {
  FREE_STUDENT_CLASS,
  GRADES,
  formatClassName,
  getClassesByGrade,
  parseClassName,
  type Grade,
  type StudentType,
} from '../constants/classes'

export interface ClassSelectionValue {
  studentType: StudentType | null
  grade: Grade | null
  className: string | null
}

interface ClassSelectorProps {
  studentType: StudentType | null
  grade: Grade | null
  className: string | null
  onChange: (next: ClassSelectionValue) => void
  disabled?: boolean
}

export function ClassSelector({
  studentType,
  grade,
  className,
  onChange,
  disabled = false,
}: ClassSelectorProps) {
  const parsed = parseClassName(className)
  const resolvedType: StudentType | null = studentType ?? parsed.studentType
  const resolvedGrade: Grade | null =
    resolvedType === 'school' ? (grade ?? parsed.grade) : null
  const resolvedClassName: string | null =
    resolvedType === 'free'
      ? FREE_STUDENT_CLASS
      : resolvedGrade && parsed.suffix
        ? formatClassName(resolvedGrade, parsed.suffix)
        : className && className !== FREE_STUDENT_CLASS
          ? className
          : null

  const gradeClasses = resolvedGrade ? getClassesByGrade(resolvedGrade) : []

  function handleSelectType(nextType: StudentType) {
    if (disabled) return
    if (nextType === 'free') {
      onChange({
        studentType: 'free',
        grade: null,
        className: FREE_STUDENT_CLASS,
      })
      return
    }

    const nextGrade = parsed.grade ?? (grade && (GRADES as readonly number[]).includes(grade) ? grade : null)
    const nextClass =
      nextGrade && parsed.suffix ? formatClassName(nextGrade, parsed.suffix) : null
    onChange({
      studentType: 'school',
      grade: nextGrade,
      className: nextClass,
    })
  }

  function handleSelectGrade(nextGrade: Grade) {
    if (disabled) return
    const nextClass = parsed.suffix ? formatClassName(nextGrade, parsed.suffix) : null
    onChange({
      studentType: 'school',
      grade: nextGrade,
      className: nextClass,
    })
  }

  function handleSelectClass(nextClass: string) {
    if (disabled || !resolvedGrade) return
    onChange({
      studentType: 'school',
      grade: resolvedGrade,
      className: nextClass,
    })
  }

  return (
    <div className="space-y-4">
      {/* Bước 1: Chọn đối tượng học sinh */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleSelectType('school')}
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
            resolvedType === 'school'
              ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-200'
              : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
          }`}
        >
          <span
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              resolvedType === 'school'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">Học sinh trong trường</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              Chọn Khối (10, 11, 12) và tên lớp chính thức của bạn.
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleSelectType('free')}
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
            resolvedType === 'free'
              ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-200'
              : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
          }`}
        >
          <span
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              resolvedType === 'free'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <UserRound className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">Học sinh tự do</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              Dành cho học sinh tự học hoặc không thuộc biên chế lớp trong trường.
            </p>
          </div>
        </button>
      </div>

      {/* Bước 2 (nếu chọn Học sinh trong trường): Chọn Khối & Lớp */}
      {resolvedType === 'school' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Chọn Khối lớp
            </p>
            <div className="grid grid-cols-3 gap-2">
              {GRADES.map((g) => {
                const active = resolvedGrade === g
                return (
                  <button
                    key={g}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectGrade(g)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60'
                    }`}
                  >
                    Khối {g}
                  </button>
                )
              })}
            </div>
          </div>

          {resolvedGrade && (
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Chọn Lớp (Khối {resolvedGrade})
              </p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {gradeClasses.map((itemClass) => {
                  const selected = resolvedClassName === itemClass
                  return (
                    <button
                      key={itemClass}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectClass(itemClass)}
                      className={`cursor-pointer rounded-xl border px-2 py-2 text-center text-xs font-semibold transition sm:text-sm disabled:cursor-not-allowed disabled:opacity-60 ${
                        selected
                          ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'
                      }`}
                    >
                      {itemClass}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {resolvedGrade && resolvedClassName && gradeClasses.includes(resolvedClassName) ? (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-semibold text-blue-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              <span>Lớp đã chọn: {resolvedClassName}</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {resolvedGrade
                ? `Vui lòng bấm chọn tên lớp thuộc Khối ${resolvedGrade} ở lưới phía trên.`
                : 'Vui lòng chọn Khối 10, Khối 11 hoặc Khối 12 để hiển thị danh sách lớp.'}
            </p>
          )}
        </div>
      )}

      {resolvedType === 'free' && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-semibold text-blue-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
          <span>Đối tượng đã chọn: {FREE_STUDENT_CLASS}</span>
        </div>
      )}
    </div>
  )
}
