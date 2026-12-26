import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  GraduationCap,
  Loader2,
  Lock,
  Pencil,
  Search,
  Unlock,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react'
import {
  FREE_STUDENT_CLASS,
  UNASSIGNED_CLASS_LABEL,
  compareClassNames,
  getClassesByGrade,
  parseClassName,
  type Grade,
} from '../../constants/classes'
import { useAuth } from '../../contexts/AuthContext'
import { validateRealFullName } from '../../lib/profileName'
import { supabase } from '../../lib/supabase'
import {
  USER_ROLE_LABELS,
  USER_STATUS_LABELS,
  type Profile,
  type ReviewerSubject,
  type Subject,
  type UserRole,
  type UserStatus,
} from '../../types/database'
import { ClassSelector, type ClassSelectionValue } from '../ClassSelector'

type GradeFilterOption = 'all' | '10' | '11' | '12' | 'free' | 'unassigned'

function getProfileClassMeta(profile: Profile): {
  trimmedClass: string
  effectiveGrade: Grade | null
  isFree: boolean
  isUnassigned: boolean
} {
  const trimmedClass = profile.class_name?.trim() || ''
  const parsed = parseClassName(trimmedClass)
  const effectiveGrade = profile.grade ?? parsed.grade
  const isFree =
    profile.student_type === 'free' ||
    trimmedClass.toLowerCase() === FREE_STUDENT_CLASS.toLowerCase()
  const isUnassigned = !trimmedClass

  return { trimmedClass, effectiveGrade, isFree, isUnassigned }
}

function getClassBadgeClass(profile: Profile): string {
  const { effectiveGrade, isFree, isUnassigned } = getProfileClassMeta(profile)
  if (isUnassigned) {
    return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
  }
  if (isFree) {
    return 'bg-teal-50 text-teal-700 ring-1 ring-teal-200'
  }
  if (effectiveGrade === 10) {
    return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
  }
  if (effectiveGrade === 11) {
    return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
  }
  if (effectiveGrade === 12) {
    return 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
  }
  return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
}

export function AdminAccountsTab() {
  const { user: currentUser, refreshProfile } = useAuth()

  const [profiles, setProfiles] = useState<Profile[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [assignments, setAssignments] = useState<ReviewerSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all')
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')
  const [gradeFilter, setGradeFilter] = useState<GradeFilterOption>('all')
  const [classFilter, setClassFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')

  const [busyUserId, setBusyUserId] = useState<string | null>(null)

  // Trạng thái chỉnh sửa phân công môn cho Reviewer đang chọn
  const [editingReviewerId, setEditingReviewerId] = useState<string | null>(null)
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  const [savingAssignment, setSavingAssignment] = useState(false)

  // Modal sửa tên & lớp cho học sinh
  const [editingClassTarget, setEditingClassTarget] = useState<Profile | null>(null)
  const [modalFullName, setModalFullName] = useState('')
  const [modalClassSelection, setModalClassSelection] = useState<ClassSelectionValue>({
    studentType: null,
    grade: null,
    className: null,
  })
  const [savingClass, setSavingClass] = useState(false)
  const [modalClassError, setModalClassError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [profilesRes, subjectsRes, assignmentsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, email, full_name, avatar_url, school_name, grade, class_name, student_type, role, status',
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('subjects')
        .select('id, slug, name, description, icon, sort_order, is_published')
        .order('sort_order', { ascending: true }),
      supabase.from('reviewer_subjects').select('reviewer_id, subject_id, assigned_by, assigned_at'),
    ])

    if (profilesRes.error || subjectsRes.error || assignmentsRes.error) {
      setError(
        profilesRes.error?.message ||
          subjectsRes.error?.message ||
          assignmentsRes.error?.message ||
          'Không thể tải dữ liệu tài khoản.',
      )
      setLoading(false)
      return
    }

    setProfiles((profilesRes.data as Profile[]) ?? [])
    setSubjects((subjectsRes.data as Subject[]) ?? [])
    setAssignments((assignmentsRes.data as ReviewerSubject[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  // Danh sách lớp đang có ít nhất 1 học sinh đăng ký (khi lọc "Tất cả khối")
  const registeredStudentClasses = useMemo(() => {
    const classSet = new Set<string>()
    for (const p of profiles) {
      if (p.role !== 'student') continue
      const trimmed = p.class_name?.trim()
      if (trimmed) {
        classSet.add(trimmed)
      }
    }
    return Array.from(classSet).sort(compareClassNames)
  }, [profiles])

  const classDropdownOptions = useMemo(() => {
    if (gradeFilter === '10' || gradeFilter === '11' || gradeFilter === '12') {
      return getClassesByGrade(Number(gradeFilter))
    }
    if (gradeFilter === 'all') {
      return registeredStudentClasses
    }
    return []
  }, [gradeFilter, registeredStudentClasses])

  function handleChangeGradeFilter(nextGradeFilter: GradeFilterOption) {
    setGradeFilter(nextGradeFilter)
    if (nextGradeFilter === 'free' || nextGradeFilter === 'unassigned') {
      setClassFilter('all')
      return
    }
    if (nextGradeFilter === '10' || nextGradeFilter === '11' || nextGradeFilter === '12') {
      const validClasses = getClassesByGrade(Number(nextGradeFilter))
      if (classFilter !== 'all' && !validClasses.includes(classFilter)) {
        setClassFilter('all')
      }
      return
    }
    if (classFilter !== 'all' && !registeredStudentClasses.includes(classFilter)) {
      setClassFilter('all')
    }
  }

  function openChangeClassModal(target: Profile) {
    const parsed = parseClassName(target.class_name)
    setEditingClassTarget(target)
    setModalFullName(target.full_name?.trim() || '')
    setModalClassSelection({
      studentType: target.student_type ?? parsed.studentType,
      grade: target.grade ?? parsed.grade,
      className: target.class_name?.trim() || null,
    })
    setModalClassError(null)
  }

  async function handleSaveStudentClass() {
    if (!editingClassTarget) return

    const nameCheck = validateRealFullName(modalFullName)
    if (!nameCheck.valid) {
      setModalClassError(nameCheck.error)
      return
    }

    if (!modalClassSelection.studentType && editingClassTarget.class_name?.trim()) {
      setModalClassError('Vui lòng chọn đối tượng: Học sinh trong trường hoặc Học sinh tự do.')
      return
    }

    if (
      modalClassSelection.studentType === 'school' &&
      (!modalClassSelection.grade ||
        !modalClassSelection.className ||
        !getClassesByGrade(modalClassSelection.grade).includes(modalClassSelection.className))
    ) {
      setModalClassError('Vui lòng chọn đầy đủ Khối và Tên lớp hợp lệ.')
      return
    }

    const nextStudentType = modalClassSelection.studentType
    const nextGrade = nextStudentType === 'school' ? modalClassSelection.grade : null
    const nextClassName =
      nextStudentType === 'free'
        ? FREE_STUDENT_CLASS
        : nextStudentType === 'school'
          ? modalClassSelection.className
          : null

    setSavingClass(true)
    setModalClassError(null)
    setError(null)
    setSuccessMsg(null)

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        full_name: nameCheck.normalized,
        student_type: nextStudentType,
        grade: nextGrade,
        class_name: nextClassName,
      })
      .eq('id', editingClassTarget.id)

    setSavingClass(false)
    if (updateError) {
      setModalClassError(`Không thể cập nhật thông tin: ${updateError.message}`)
      return
    }

    if (editingClassTarget.id === currentUser?.id) {
      await refreshProfile()
    }
    setEditingClassTarget(null)
    setSuccessMsg(
      `Đã cập nhật thông tin cho ${nameCheck.normalized}${nextClassName ? ` (${nextClassName})` : ''}.`,
    )
    await loadData()
  }

  async function handleUpdateStatus(target: Profile, nextStatus: UserStatus) {
    setError(null)
    setSuccessMsg(null)
    setBusyUserId(target.id)

    const updatePayload: {
      status: UserStatus
      approved_at?: string
      approved_by?: string
    } = { status: nextStatus }

    if (nextStatus === 'active') {
      updatePayload.approved_at = new Date().toISOString()
      if (currentUser?.id) {
        updatePayload.approved_by = currentUser.id
      }
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', target.id)

    setBusyUserId(null)
    if (updateError) {
      setError(updateError.message)
      return
    }

    setSuccessMsg(
      `Đã cập nhật trạng thái của ${target.email} thành "${USER_STATUS_LABELS[nextStatus]}".`,
    )
    await loadData()
  }

  async function handleSetReviewerRole(target: Profile, makeReviewer: boolean) {
    setError(null)
    setSuccessMsg(null)
    setBusyUserId(target.id)

    const nextRole: UserRole = makeReviewer ? 'reviewer' : 'student'
    const payload: {
      role: UserRole
      status?: UserStatus
      approved_at?: string
      approved_by?: string
    } = { role: nextRole }

    if (makeReviewer) {
      payload.status = 'active'
      payload.approved_at = new Date().toISOString()
      if (currentUser?.id) {
        payload.approved_by = currentUser.id
      }
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', target.id)

    if (updateError) {
      setBusyUserId(null)
      setError(updateError.message)
      return
    }

    if (!makeReviewer) {
      await supabase.from('reviewer_subjects').delete().eq('reviewer_id', target.id)
      if (editingReviewerId === target.id) {
        setEditingReviewerId(null)
      }
    }

    setBusyUserId(null)
    setSuccessMsg(
      makeReviewer
        ? `Đã cấp quyền GV bộ môn (Reviewer) và kích hoạt cho ${target.email}. Hãy tích chọn môn phụ trách bên dưới.`
        : `Đã chuyển ${target.email} về vai trò Học sinh.`,
    )
    await loadData()

    if (makeReviewer) {
      openSubjectAssignment(target.id)
    }
  }

  function openSubjectAssignment(reviewerId: string) {
    const currentIds = assignments
      .filter((a) => a.reviewer_id === reviewerId)
      .map((a) => a.subject_id)
    setEditingReviewerId(reviewerId)
    setSelectedSubjectIds(currentIds)
  }

  function toggleSubjectSelection(subjectId: string) {
    setSelectedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId],
    )
  }

  async function handleSaveAssignments(reviewerId: string) {
    setSavingAssignment(true)
    setError(null)
    setSuccessMsg(null)

    const existingIds = assignments
      .filter((a) => a.reviewer_id === reviewerId)
      .map((a) => a.subject_id)

    const toAdd = selectedSubjectIds.filter((id) => !existingIds.includes(id))
    const toRemove = existingIds.filter((id) => !selectedSubjectIds.includes(id))

    if (toRemove.length > 0) {
      const { error: deleteError } = await supabase
        .from('reviewer_subjects')
        .delete()
        .eq('reviewer_id', reviewerId)
        .in('subject_id', toRemove)

      if (deleteError) {
        setSavingAssignment(false)
        setError(deleteError.message)
        return
      }
    }

    if (toAdd.length > 0) {
      const { error: insertError } = await supabase.from('reviewer_subjects').insert(
        toAdd.map((subjectId) => ({
          reviewer_id: reviewerId,
          subject_id: subjectId,
          assigned_by: currentUser?.id ?? null,
        })),
      )

      if (insertError) {
        setSavingAssignment(false)
        setError(insertError.message)
        return
      }
    }

    setSavingAssignment(false)
    setEditingReviewerId(null)
    setSuccessMsg('Đã lưu phân công môn cho giáo viên bộ môn.')
    await loadData()
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]))
  const keyword = searchTerm.trim().toLowerCase()

  const filteredProfiles = profiles.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    if (roleFilter !== 'all' && p.role !== roleFilter) return false

    const { trimmedClass, effectiveGrade, isFree, isUnassigned } = getProfileClassMeta(p)

    if (gradeFilter === '10' || gradeFilter === '11' || gradeFilter === '12') {
      if (isFree || effectiveGrade !== Number(gradeFilter)) return false
    } else if (gradeFilter === 'free') {
      if (!isFree) return false
    } else if (gradeFilter === 'unassigned') {
      if (!isUnassigned) return false
    }

    if (classFilter !== 'all' && trimmedClass !== classFilter) {
      return false
    }

    if (keyword) {
      const haystack = `${p.email} ${p.full_name ?? ''} ${p.class_name ?? ''} ${p.school_name ?? ''}`.toLowerCase()
      if (!haystack.includes(keyword)) return false
    }
    return true
  })

  const pendingCount = profiles.filter((p) => p.status === 'pending').length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Tài khoản &amp; Phân công môn</h2>
          <p className="text-sm text-slate-600">
            Phê duyệt tài khoản học sinh, xếp/đổi lớp, khóa/mở khóa và phân công môn cho Giáo viên
            bộ môn (Reviewer).
          </p>
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
          >
            Có {pendingCount} tài khoản đang chờ duyệt
          </button>
        )}
      </div>

      {/* Bộ lọc */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm email, họ tên, lớp..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | UserStatus)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="pending">Chờ duyệt (pending)</option>
          <option value="active">Đang hoạt động (active)</option>
          <option value="locked">Tạm khóa (locked)</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
        >
          <option value="all">Tất cả vai trò</option>
          <option value="student">Học sinh (student)</option>
          <option value="reviewer">GV bộ môn (reviewer)</option>
          <option value="admin">Quản trị viên (admin)</option>
        </select>

        <select
          value={gradeFilter}
          onChange={(e) => handleChangeGradeFilter(e.target.value as GradeFilterOption)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
        >
          <option value="all">Tất cả khối</option>
          <option value="10">Khối 10</option>
          <option value="11">Khối 11</option>
          <option value="12">Khối 12</option>
          <option value="free">Học sinh tự do</option>
          <option value="unassigned">Chưa chọn lớp</option>
        </select>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          disabled={gradeFilter === 'free' || gradeFilter === 'unassigned'}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="all">
            {gradeFilter === '10' || gradeFilter === '11' || gradeFilter === '12'
              ? `Tất cả lớp Khối ${gradeFilter}`
              : 'Tất cả lớp'}
          </option>
          {classDropdownOptions.map((cls) => (
            <option key={cls} value={cls}>
              {cls}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tải danh sách tài khoản...
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Không tìm thấy tài khoản phù hợp bộ lọc.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Tài khoản</th>
                <th className="px-4 py-3">Lớp</th>
                <th className="px-4 py-3">Vai trò &amp; Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProfiles.map((p) => {
                const isSelf = p.id === currentUser?.id
                const isBusy = busyUserId === p.id
                const assignedIds = assignments
                  .filter((a) => a.reviewer_id === p.id)
                  .map((a) => a.subject_id)
                const isEditingSubjects = editingReviewerId === p.id
                const { trimmedClass, isUnassigned } = getProfileClassMeta(p)

                return (
                  <FragmentRow
                    key={p.id}
                    profile={p}
                    isSelf={isSelf}
                    isBusy={isBusy}
                    trimmedClass={trimmedClass}
                    isUnassigned={isUnassigned}
                    assignedIds={assignedIds}
                    isEditingSubjects={isEditingSubjects}
                    subjectMap={subjectMap}
                    subjects={subjects}
                    selectedSubjectIds={selectedSubjectIds}
                    savingAssignment={savingAssignment}
                    onUpdateStatus={handleUpdateStatus}
                    onOpenChangeClass={openChangeClassModal}
                    onSetReviewerRole={handleSetReviewerRole}
                    onToggleReviewerEditor={() =>
                      isEditingSubjects ? setEditingReviewerId(null) : openSubjectAssignment(p.id)
                    }
                    onToggleSubject={toggleSubjectSelection}
                    onSaveAssignments={handleSaveAssignments}
                    onCloseReviewerEditor={() => setEditingReviewerId(null)}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Sửa tên & lớp cho học sinh */}
      {editingClassTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-change-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <div>
                  <h3 id="admin-change-class-title" className="text-base font-bold text-slate-900">
                    Sửa tên &amp; lớp học sinh
                  </h3>
                  <p className="text-xs text-slate-600">{editingClassTarget.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingClassTarget(null)}
                disabled={savingClass}
                aria-label="Đóng hộp thoại"
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="admin-edit-full-name"
                  className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
                >
                  Họ và tên <span className="text-red-500">*</span>
                </label>
                <input
                  id="admin-edit-full-name"
                  type="text"
                  value={modalFullName}
                  onChange={(e) => setModalFullName(e.target.value)}
                  placeholder="Nhập đầy đủ họ và tên thật, ví dụ: Nguyễn Minh Anh"
                  disabled={savingClass}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                  Lớp học
                </p>
                <ClassSelector
                  studentType={modalClassSelection.studentType}
                  grade={modalClassSelection.grade}
                  className={modalClassSelection.className}
                  onChange={setModalClassSelection}
                  disabled={savingClass}
                />
              </div>

              {modalClassError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {modalClassError}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingClassTarget(null)}
                  disabled={savingClass}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveStudentClass()}
                  disabled={savingClass}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingClass && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

interface FragmentRowProps {
  profile: Profile
  isSelf: boolean
  isBusy: boolean
  trimmedClass: string
  isUnassigned: boolean
  assignedIds: string[]
  isEditingSubjects: boolean
  subjectMap: Map<string, string>
  subjects: Subject[]
  selectedSubjectIds: string[]
  savingAssignment: boolean
  onUpdateStatus: (target: Profile, nextStatus: UserStatus) => Promise<void>
  onOpenChangeClass: (target: Profile) => void
  onSetReviewerRole: (target: Profile, makeReviewer: boolean) => Promise<void>
  onToggleReviewerEditor: () => void
  onToggleSubject: (subjectId: string) => void
  onSaveAssignments: (reviewerId: string) => Promise<void>
  onCloseReviewerEditor: () => void
}

function FragmentRow({
  profile: p,
  isSelf,
  isBusy,
  trimmedClass,
  isUnassigned,
  assignedIds,
  isEditingSubjects,
  subjectMap,
  subjects,
  selectedSubjectIds,
  savingAssignment,
  onUpdateStatus,
  onOpenChangeClass,
  onSetReviewerRole,
  onToggleReviewerEditor,
  onToggleSubject,
  onSaveAssignments,
  onCloseReviewerEditor,
}: FragmentRowProps) {
  return (
    <>
      <tr className="align-top hover:bg-slate-50/70">
        {/* Cột 1: Thông tin tài khoản */}
        <td className="px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-900">{p.full_name?.trim() || p.email}</span>
            {isSelf && (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                Bạn
              </span>
            )}
          </div>
          {p.full_name?.trim() && <p className="mt-0.5 text-xs text-slate-600">{p.email}</p>}
          {p.school_name && <p className="mt-0.5 text-xs text-slate-500">{p.school_name}</p>}
        </td>

        {/* Cột 2: Lớp */}
        <td className="px-4 py-3.5 whitespace-nowrap">
          {p.role === 'student' || !isUnassigned ? (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getClassBadgeClass(
                p,
              )}`}
            >
              {isUnassigned ? UNASSIGNED_CLASS_LABEL : trimmedClass}
            </span>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </td>

        {/* Cột 3: Vai trò & Trạng thái */}
        <td className="px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                p.role === 'admin'
                  ? 'bg-slate-900 text-white'
                  : p.role === 'reviewer'
                    ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200'
                    : 'bg-blue-50 text-blue-700'
              }`}
            >
              {USER_ROLE_LABELS[p.role]}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                p.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700'
                  : p.status === 'locked'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-amber-50 text-amber-800'
              }`}
            >
              {USER_STATUS_LABELS[p.status]}
            </span>
          </div>

          {p.role === 'reviewer' && (
            <p className="mt-1.5 text-xs text-violet-700">
              Môn phụ trách:{' '}
              {assignedIds.length > 0
                ? assignedIds.map((id) => subjectMap.get(id) ?? 'Môn').join(', ')
                : 'Chưa phân công môn nào'}
            </p>
          )}
        </td>

        {/* Cột 4: Thao tác */}
        <td className="px-4 py-3.5">
          <div className="flex flex-wrap justify-end gap-1.5">
            {p.role === 'student' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenChangeClass(p)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Sửa tên / lớp
              </button>
            )}

            {p.status === 'pending' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onUpdateStatus(p, 'active')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Phê duyệt
              </button>
            )}

            {p.status === 'locked' ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onUpdateStatus(p, 'active')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
              >
                <Unlock className="h-3.5 w-3.5" />
                Mở khóa
              </button>
            ) : (
              !isSelf && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onUpdateStatus(p, 'locked')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Khóa
                </button>
              )
            )}

            {p.role === 'student' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onSetReviewerRole(p, true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
              >
                <UserCog className="h-3.5 w-3.5" />
                Gán GV
              </button>
            )}

            {p.role === 'reviewer' && (
              <>
                <button
                  type="button"
                  onClick={onToggleReviewerEditor}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
                >
                  Phân công môn
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onSetReviewerRole(p, false)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Chuyển về HS
                </button>
              </>
            )}
          </div>
        </td>
      </tr>

      {isEditingSubjects && (
        <tr className="bg-violet-50/50">
          <td colSpan={4} className="px-4 py-4">
            <p className="text-xs font-bold text-violet-900">
              Chọn các môn phụ trách cho {p.full_name?.trim() || p.email}:
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4">
              {subjects.map((subj) => {
                const checked = selectedSubjectIds.includes(subj.id)
                return (
                  <label
                    key={subj.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                      checked
                        ? 'border-violet-500 bg-white font-semibold text-violet-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSubject(subj.id)}
                      className="h-4 w-4 rounded text-violet-600"
                    />
                    <span className="truncate">{subj.name}</span>
                  </label>
                )
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={savingAssignment}
                onClick={() => void onSaveAssignments(p.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                {savingAssignment && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Lưu phân công môn
              </button>
              <button
                type="button"
                onClick={onCloseReviewerEditor}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                Đóng
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
