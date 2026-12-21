import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileWarning,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { QuizPreviewList } from '../components/QuizPreviewList'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import {
  ORIGIN_TYPE_LABELS,
  RESOURCE_TYPE_LABELS,
  SUBMISSION_GROUP_LABELS,
  SUBMISSION_STATUS_LABELS,
  type ResourceSubmission,
  type Subject,
  type SubmissionStatus,
} from '../types/database'
import { countQuizQuestions } from '../types/quiz'

interface ReviewSubmissionItem extends ResourceSubmission {
  subjects: {
    id: string
    name: string
  } | null
  lessons: {
    id: string
    title: string
  } | null
}

const STATUS_BADGE: Record<SubmissionStatus, string> = {
  pending_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  content_approved: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  needs_revision: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
  rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  published: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
}

export function ReviewPage() {
  const { user, profile, loading: authLoading, isAdminActive, isReviewerOrAdminActive } = useAuth()

  const [assignedSubjects, setAssignedSubjects] = useState<Subject[]>([])
  const [submissions, setSubmissions] = useState<ReviewSubmissionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('pending_review')
  const [subjectFilter, setSubjectFilter] = useState('all')

  const [notesById, setNotesById] = useState<Record<string, string>>({})
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [expandedQuizIds, setExpandedQuizIds] = useState<Record<string, boolean>>({})
  const [signingId, setSigningId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const uid = user?.id

  const loadReviewQueue = useCallback(async () => {
    if (!uid || !isReviewerOrAdminActive) return
    setLoading(true)
    setError(null)

    let allowedSubjectIds: string[] | null = null

    if (!isAdminActive) {
      const { data: rsData, error: rsError } = await supabase
        .from('reviewer_subjects')
        .select('subject_id')
        .eq('reviewer_id', uid)

      if (rsError) {
        setError(rsError.message)
        setLoading(false)
        return
      }
      allowedSubjectIds = ((rsData as Array<{ subject_id: string }> | null) ?? []).map(
        (r) => r.subject_id,
      )
    }

    let subjectsQuery = supabase
      .from('subjects')
      .select('id, slug, name, description, icon, sort_order, is_published')
      .order('sort_order', { ascending: true })

    if (allowedSubjectIds !== null) {
      if (allowedSubjectIds.length === 0) {
        setAssignedSubjects([])
        setSubmissions([])
        setLoading(false)
        return
      }
      subjectsQuery = subjectsQuery.in('id', allowedSubjectIds)
    }

    let subsQuery = supabase
      .from('resource_submissions')
      .select('*, subjects(id, name), lessons(id, title)')
      .order('created_at', { ascending: false })

    if (allowedSubjectIds !== null) {
      subsQuery = subsQuery.in('subject_id', allowedSubjectIds)
    }

    const [subjectsRes, subsRes] = await Promise.all([subjectsQuery, subsQuery])

    if (subjectsRes.error || subsRes.error) {
      setError(subjectsRes.error?.message || subsRes.error?.message || 'Không thể tải hàng chờ.')
      setLoading(false)
      return
    }

    const list = (subsRes.data as unknown as ReviewSubmissionItem[]) ?? []
    setAssignedSubjects((subjectsRes.data as Subject[]) ?? [])
    setSubmissions(list)

    const initialNotes: Record<string, string> = {}
    for (const item of list) {
      initialNotes[item.id] = item.reviewer_note ?? ''
    }
    setNotesById(initialNotes)
    setLoading(false)
  }, [uid, isReviewerOrAdminActive, isAdminActive])

  useEffect(() => {
    if (!authLoading && isReviewerOrAdminActive) {
      void Promise.resolve().then(() => loadReviewQueue())
    }
  }, [authLoading, isReviewerOrAdminActive, loadReviewQueue])

  async function handleCreateSignedPreview(item: ReviewSubmissionItem) {
    if (!item.storage_path) return
    setError(null)
    setSigningId(item.id)

    const { data, error: signError } = await supabase.storage
      .from('submissions-private')
      .createSignedUrl(item.storage_path, 300)

    setSigningId(null)
    if (signError || !data?.signedUrl) {
      setError(signError?.message || 'Không thể tạo liên kết xem trước tạm thời.')
      return
    }

    setSignedUrls((prev) => ({ ...prev, [item.id]: data.signedUrl }))
  }

  async function handleReviewDecision(
    item: ReviewSubmissionItem,
    decision: 'content_approved' | 'needs_revision' | 'rejected',
  ) {
    setError(null)
    setSuccessMsg(null)

    const note = (notesById[item.id] ?? '').trim()
    if ((decision === 'needs_revision' || decision === 'rejected') && !note) {
      setError('Vui lòng nhập nhận xét chuyên môn khi chọn "Yêu cầu chỉnh sửa" hoặc "Không đạt".')
      return
    }

    setBusyId(item.id)
    const { error: updateError } = await supabase
      .from('resource_submissions')
      .update({
        status: decision,
        reviewer_note: note || null,
      })
      .eq('id', item.id)

    setBusyId(null)
    if (updateError) {
      setError(updateError.message)
      return
    }

    setSuccessMsg(
      `Đã cập nhật thẩm định cho "${item.title}": ${SUBMISSION_STATUS_LABELS[decision]}.`,
    )
    await loadReviewQueue()
  }

  if (authLoading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-12 text-sm text-slate-600 sm:px-6">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Đang kiểm tra quyền thẩm định...
      </div>
    )
  }

  if (!isReviewerOrAdminActive) {
    return <Navigate to="/" replace />
  }

  const filteredSubmissions = submissions.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false
    if (subjectFilter !== 'all' && item.subject_id !== subjectFilter) return false
    return true
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-violet-700 uppercase">
              <ClipboardCheck className="h-4 w-4" />
              Thẩm định chuyên môn (Reviewer)
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              Duyệt nội dung học liệu đóng góp
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdminActive
                ? 'Bạn đang xem ở chế độ Quản trị viên (hiển thị tất cả môn).'
                : `Môn được phân công: ${
                    assignedSubjects.length > 0
                      ? assignedSubjects.map((s) => s.name).join(', ')
                      : 'Chưa phân công'
                  }.`}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SubmissionStatus)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending_review">Chờ duyệt chuyên môn</option>
            <option value="content_approved">Đạt chuyên môn – Chờ xuất bản</option>
            <option value="needs_revision">Cần chỉnh sửa</option>
            <option value="rejected">Không đạt</option>
            <option value="published">Đã công khai</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
          >
            <option value="all">Tất cả môn được giao</option>
            {assignedSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          Đang tải danh sách bài chờ thẩm định...
        </div>
      ) : assignedSubjects.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Tài khoản của bạn chưa được phân công môn thẩm định nào trong bảng{' '}
          <code>reviewer_subjects</code>. Vui lòng liên hệ Admin.
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Không có học liệu nào phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSubmissions.map((item) => {
            const signedUrl = signedUrls[item.id]
            const isOwnSubmission = item.submitted_by === user?.id && profile?.role === 'reviewer'
            const canReview = item.status !== 'published' && !isOwnSubmission
            const isImageFile = Boolean(item.file_mime_type?.startsWith('image/'))

            return (
              <article
                key={item.id}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[item.status]}`}
                    >
                      {SUBMISSION_STATUS_LABELS[item.status]}
                    </span>
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                      {item.subjects?.name ?? 'Môn học'} • Lớp {item.grade}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {RESOURCE_TYPE_LABELS[item.resource_type]}
                    </span>
                    {item.quiz_data && (
                      <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
                        Thi trực tiếp ({countQuizQuestions(item.quiz_data)} câu)
                      </span>
                    )}
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {SUBMISSION_GROUP_LABELS[item.submission_group]}
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-bold text-slate-900 sm:text-lg">{item.title}</h2>
                  {item.lessons?.title && (
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                      Bài học: {item.lessons.title}
                    </p>
                  )}
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{item.description}</p>
                </div>

                {/* Thông tin nguồn gốc & AI */}
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 sm:grid-cols-2">
                  <p>
                    <strong>Nguồn gốc:</strong> {ORIGIN_TYPE_LABELS[item.origin_type]}
                  </p>
                  <p>
                    <strong>Tác giả / Nhóm:</strong> {item.author_name}
                    {item.author_class ? ` (${item.author_class})` : ''}
                  </p>
                  {item.mentor_name && (
                    <p>
                      <strong>GV hướng dẫn:</strong> {item.mentor_name}
                    </p>
                  )}
                  {item.source_reference && (
                    <p>
                      <strong>Nguồn tham khảo:</strong> {item.source_reference}
                    </p>
                  )}
                  {item.is_ai_assisted && (
                    <p className="sm:col-span-2">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                        <Sparkles className="h-3.5 w-3.5" />
                        Có ứng dụng AI:
                      </span>{' '}
                      {item.ai_tools || 'Không ghi rõ công cụ'}
                      {item.ai_process_note ? ` — Kiểm chứng: ${item.ai_process_note}` : ''}
                    </p>
                  )}
                </div>

                {/* Xem trước tệp riêng tư hoặc link ngoài */}
                <div className="space-y-3">
                  {item.storage_path && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => void handleCreateSignedPreview(item)}
                        disabled={signingId === item.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {signingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Eye className="h-4 w-4 text-blue-600" />
                        )}
                        {signedUrl
                          ? 'Tạo lại liên kết xem trước (5 phút)'
                          : `Xem trước tệp (${item.file_name || 'tệp đính kèm'})`}
                      </button>

                      {signedUrl && (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3">
                          {isImageFile ? (
                            <img
                              src={signedUrl}
                              alt={item.title}
                              className="mx-auto max-h-[420px] rounded-lg object-contain"
                            />
                          ) : (
                            <a
                              href={signedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
                            >
                              Mở tài liệu PDF trong tab mới (hiệu lực 5 phút)
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {item.external_url && (
                    <a
                      href={item.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      Mở liên kết để kiểm tra nội dung
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}

                  {item.quiz_data && (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedQuizIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                      >
                        <Eye className="h-4 w-4" />
                        {expandedQuizIds[item.id]
                          ? 'Thu gọn nội dung đề thi'
                          : `Xem trước câu hỏi đề thi (${countQuizQuestions(item.quiz_data)} câu)`}
                      </button>

                      {expandedQuizIds[item.id] && (
                        <div className="max-h-[460px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <QuizPreviewList quizData={item.quiz_data} />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Khu vực quyết định chuyên môn của Reviewer (KHÔNG có nút Xuất bản) */}
                {isOwnSubmission ? (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    <FileWarning className="h-4 w-4 shrink-0 text-slate-500" />
                    Bạn là người gửi bài này nên theo quy tắc phân quyền bạn không thể tự thẩm định.
                  </div>
                ) : canReview ? (
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nhận xét chuyên môn (bắt buộc nếu Yêu cầu chỉnh sửa hoặc Không đạt)
                      </label>
                      <textarea
                        rows={2}
                        value={notesById[item.id] ?? ''}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Ghi rõ nội dung cần chỉnh sửa hoặc góp ý chuyên môn..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReviewDecision(item, 'content_approved')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Đạt yêu cầu
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReviewDecision(item, 'needs_revision')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Yêu cầu chỉnh sửa
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleReviewDecision(item, 'rejected')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Không đạt
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
