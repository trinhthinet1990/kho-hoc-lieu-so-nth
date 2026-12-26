import { useEffect, useState, type FormEvent } from 'react'
import { GraduationCap, Loader2, LogOut } from 'lucide-react'
import { FREE_STUDENT_CLASS, getClassesByGrade, parseClassName } from '../constants/classes'
import { useAuth } from '../contexts/AuthContext'
import { validateRealFullName } from '../lib/profileName'
import { supabase } from '../lib/supabase'
import { ClassSelector, type ClassSelectionValue } from './ClassSelector'

export function ClassOnboardingModal() {
  const { user, profile, loading, refreshProfile, signOut } = useAuth()

  const shouldShow =
    !loading &&
    Boolean(user) &&
    Boolean(profile) &&
    profile?.role === 'student' &&
    profile?.status !== 'locked' &&
    !profile?.class_name?.trim()

  const [fullName, setFullName] = useState('')
  const [selection, setSelection] = useState<ClassSelectionValue>({
    studentType: null,
    grade: null,
    className: null,
  })
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!shouldShow || !profile) return

    const parsed = parseClassName(profile.class_name)

    Promise.resolve().then(() => {
      // Để trống ô họ tên để học sinh tự nhập tên thật thay vì biệt danh Google/email
      setFullName('')
      setSelection({
        studentType: profile.student_type ?? parsed.studentType,
        grade: profile.grade ?? parsed.grade,
        className: profile.class_name?.trim() || null,
      })
      setErrorMessage(null)
    })
  }, [shouldShow, profile])

  if (!shouldShow || !user || !profile) {
    return null
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return

    const nameCheck = validateRealFullName(fullName)
    if (!nameCheck.valid) {
      setErrorMessage(nameCheck.error)
      return
    }

    if (!selection.studentType) {
      setErrorMessage('Vui lòng chọn đối tượng: Học sinh trong trường hoặc Học sinh tự do.')
      return
    }

    if (
      selection.studentType === 'school' &&
      (!selection.grade ||
        !selection.className ||
        !getClassesByGrade(selection.grade).includes(selection.className))
    ) {
      setErrorMessage('Vui lòng chọn đầy đủ Khối và Tên lớp của bạn.')
      return
    }

    const nextClassName =
      selection.studentType === 'free' ? FREE_STUDENT_CLASS : selection.className
    const nextGrade = selection.studentType === 'free' ? null : selection.grade

    setSaving(true)
    setErrorMessage(null)

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: nameCheck.normalized,
        student_type: selection.studentType,
        grade: nextGrade,
        class_name: nextClassName,
      })
      .eq('id', user.id)

    if (error) {
      setSaving(false)
      setErrorMessage(`Không thể lưu thông tin lớp học: ${error.message}`)
      return
    }

    await refreshProfile()
    setSaving(false)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </span>
          <div>
            <h2 id="class-onboarding-title" className="text-lg font-bold text-slate-900 sm:text-xl">
              Hoàn thiện thông tin lớp học
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Vui lòng xác nhận họ tên và chọn đúng lớp của bạn để hệ thống ghi nhận tiến trình học
              tập và kết quả kiểm tra.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="onboarding-full-name"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              id="onboarding-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nhập đầy đủ họ và tên thật, ví dụ: Nguyễn Minh Anh"
              disabled={saving}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Ghi đúng họ tên theo sổ điểm để thầy cô theo dõi và chấm bài
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              Thông tin lớp học <span className="text-red-500">*</span>
            </p>
            <ClassSelector
              studentType={selection.studentType}
              grade={selection.grade}
              className={selection.className}
              onChange={setSelection}
              disabled={saving}
            />
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col-reverse items-stretch justify-between gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => void signOut()}
              disabled={saving}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu &amp; Vào học
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
