import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Lock,
  Search,
  Unlock,
  UserCheck,
  UserCog,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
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

export function AdminAccountsTab() {
  const { user: currentUser } = useAuth()

  const [profiles, setProfiles] = useState<Profile[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [assignments, setAssignments] = useState<ReviewerSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all')
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')
  const [searchTerm, setSearchTerm] = useState('')

  const [busyUserId, setBusyUserId] = useState<string | null>(null)

  // Trạng thái chỉnh sửa phân công môn cho Reviewer đang chọn
  const [editingReviewerId, setEditingReviewerId] = useState<string | null>(null)
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  const [savingAssignment, setSavingAssignment] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [profilesRes, subjectsRes, assignmentsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, email, full_name, avatar_url, school_name, class_name, role, status')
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

    setSuccessMsg(`Đã cập nhật trạng thái của ${target.email} thành "${USER_STATUS_LABELS[nextStatus]}".`)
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

    // Nếu chuyển về student thì dọn phân công môn cũ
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
            Phê duyệt tài khoản học sinh, khóa/mở khóa và phân công môn cho Giáo viên bộ môn
            (Reviewer).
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
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo email, họ tên, lớp..."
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
        <div className="space-y-3">
          {filteredProfiles.map((p) => {
            const isSelf = p.id === currentUser?.id
            const isBusy = busyUserId === p.id
            const assignedIds = assignments
              .filter((a) => a.reviewer_id === p.id)
              .map((a) => a.subject_id)
            const isEditingSubjects = editingReviewerId === p.id

            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {p.full_name?.trim() || p.email}
                      </span>
                      {isSelf && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Bạn
                        </span>
                      )}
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

                    <p className="truncate text-xs text-slate-600">
                      {p.email}
                      {p.class_name ? ` • Lớp ${p.class_name}` : ''}
                      {p.school_name ? ` • ${p.school_name}` : ''}
                    </p>

                    {p.role === 'reviewer' && (
                      <p className="text-xs text-violet-700">
                        Môn phụ trách:{' '}
                        {assignedIds.length > 0
                          ? assignedIds.map((id) => subjectMap.get(id) ?? 'Môn').join(', ')
                          : 'Chưa phân công môn nào'}
                      </p>
                    )}
                  </div>

                  {/* Các nút thao tác nhanh */}
                  <div className="flex flex-wrap items-center gap-2">
                    {p.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(p, 'active')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Phê duyệt
                      </button>
                    )}

                    {p.status === 'locked' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(p, 'active')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Mở khóa
                      </button>
                    ) : (
                      !isSelf && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUpdateStatus(p, 'locked')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Khóa tài khoản
                        </button>
                      )
                    )}

                    {p.role === 'student' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetReviewerRole(p, true)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                      >
                        <UserCog className="h-3.5 w-3.5" />
                        Gán làm GV bộ môn
                      </button>
                    )}

                    {p.role === 'reviewer' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            isEditingSubjects
                              ? setEditingReviewerId(null)
                              : openSubjectAssignment(p.id)
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
                        >
                          Phân công môn
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSetReviewerRole(p, false)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Chuyển về HS
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Khu vực tích chọn môn phụ trách cho Reviewer */}
                {isEditingSubjects && (
                  <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/50 p-4">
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
                              onChange={() => toggleSubjectSelection(subj.id)}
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
                        onClick={() => void handleSaveAssignments(p.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                      >
                        {savingAssignment && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Lưu phân công môn
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingReviewerId(null)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
