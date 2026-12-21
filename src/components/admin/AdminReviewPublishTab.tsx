import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { QuizPreviewList } from '../QuizPreviewList'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import { slugifyVietnamese } from '../../lib/utils'
import {
  ORIGIN_TYPE_LABELS,
  RESOURCE_TYPE_LABELS,
  SUBMISSION_GROUP_LABELS,
  SUBMISSION_STATUS_LABELS,
  type ResourceSubmission,
  type Subject,
  type SubmissionStatus,
} from '../../types/database'
import { countQuizQuestions } from '../../types/quiz'

interface AdminSubmissionItem extends ResourceSubmission {
  subjects: {
    id: string
    name: string
    slug: string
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

const STATUS_PRIORITY: Record<SubmissionStatus, number> = {
  content_approved: 1,
  pending_review: 2,
  needs_revision: 3,
  rejected: 4,
  published: 5,
}

export function AdminReviewPublishTab() {
  const { user: currentUser } = useAuth()

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'active_queue' | 'all' | SubmissionStatus>(
    'active_queue',
  )
  const [subjectFilter, setSubjectFilter] = useState('all')

  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [expandedQuizIds, setExpandedQuizIds] = useState<Record<string, boolean>>({})
  const [signingId, setSigningId] = useState<string | null>(null)
  const [techCheckedMap, setTechCheckedMap] = useState<Record<string, boolean>>({})
  const [adminNotesMap, setAdminNotesMap] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [subjectsRes, subsRes] = await Promise.all([
      supabase
        .from('subjects')
        .select('id, slug, name, description, icon, sort_order, is_published')
        .order('sort_order', { ascending: true }),
      supabase
        .from('resource_submissions')
        .select('*, subjects(id, name, slug), lessons(id, title)')
        .order('created_at', { ascending: false }),
    ])

    if (subjectsRes.error || subsRes.error) {
      setError(
        subjectsRes.error?.message || subsRes.error?.message || 'Không thể tải danh sách duyệt.',
      )
      setLoading(false)
      return
    }

    const list = ((subsRes.data as unknown as AdminSubmissionItem[]) ?? []).sort((a, b) => {
      const diff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]
      if (diff !== 0) return diff
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    setSubjects((subjectsRes.data as Subject[]) ?? [])
    setSubmissions(list)

    const techInit: Record<string, boolean> = {}
    const notesInit: Record<string, string> = {}
    for (const item of list) {
      techInit[item.id] = item.technical_checked
      notesInit[item.id] = item.admin_note ?? ''
    }
    setTechCheckedMap(techInit)
    setAdminNotesMap(notesInit)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  async function handleSignedPreview(item: AdminSubmissionItem) {
    if (!item.storage_path) return
    setError(null)
    setSigningId(item.id)

    const { data, error: signError } = await supabase.storage
      .from('submissions-private')
      .createSignedUrl(item.storage_path, 300)

    setSigningId(null)
    if (signError || !data?.signedUrl) {
      setError(signError?.message || 'Không thể tạo liên kết xem trước.')
      return
    }

    setSignedUrls((prev) => ({ ...prev, [item.id]: data.signedUrl }))
  }

  async function handlePublish(item: AdminSubmissionItem) {
    setError(null)
    setSuccessMsg(null)

    const isExecutable = item.submission_group === 'executable'
    const isTechChecked = Boolean(techCheckedMap[item.id])

    if (isExecutable && !isTechChecked) {
      setError(
        'Nhóm mã thực thi bắt buộc tích xác nhận "Đã kiểm tra kỹ thuật và độ an toàn mã nguồn" trước khi xuất bản.',
      )
      return
    }

    setBusyId(item.id)

    try {
      let finalUrl = item.external_url?.trim() ?? ''

      // Nếu tệp nằm trong submissions-private -> tải về rồi đẩy sang materials-public để lấy Public URL
      if (item.storage_path) {
        const { data: downloadedBlob, error: downloadError } = await supabase.storage
          .from('submissions-private')
          .download(item.storage_path)

        if (downloadError || !downloadedBlob) {
          throw new Error(
            downloadError?.message || 'Không thể tải tệp từ kho riêng tư để chuyển sang kho công khai.',
          )
        }

        const rawName = item.file_name || item.storage_path.split('/').pop() || 'hoc-lieu'
        const baseSlug = slugifyVietnamese(rawName.replace(/\.[^.]+$/, '')) || 'hoc-lieu'
        const ext = rawName.split('.').pop()?.toLowerCase() || 'webp'
        const publicPath = `resources/${item.subject_id}/${Date.now()}-${baseSlug}.${ext}`

        const { error: uploadError } = await supabase.storage
          .from('materials-public')
          .upload(publicPath, downloadedBlob, {
            contentType: item.file_mime_type || downloadedBlob.type || 'application/octet-stream',
            upsert: false,
          })

        if (uploadError) {
          throw new Error(`Không thể sao chép sang kho công khai: ${uploadError.message}`)
        }

        const { data: publicUrlData } = supabase.storage
          .from('materials-public')
          .getPublicUrl(publicPath)

        finalUrl = publicUrlData.publicUrl
      }

      if (!finalUrl && !item.quiz_data) {
        throw new Error('Học liệu không có tệp, đường dẫn hay bộ câu hỏi hợp lệ để xuất bản.')
      }

      // Tạo bản ghi chính thức trong bảng resources
      const { data: insertedResource, error: insertError } = await supabase
        .from('resources')
        .insert({
          subject_id: item.subject_id,
          lesson_id: item.lesson_id,
          grade: item.grade,
          title: item.title,
          description: item.description,
          resource_type: item.resource_type,
          submission_group: item.submission_group,
          assessment_type: item.assessment_type,
          duration_minutes: item.duration_minutes,
          semester: item.semester,
          url: finalUrl || null,
          quiz_data: item.quiz_data ?? null,
          origin_type: item.origin_type,
          author_name: item.author_name,
          author_class: item.allow_show_class ? item.author_class : null,
          mentor_name: item.mentor_name,
          source_reference: item.source_reference,
          is_ai_assisted: item.is_ai_assisted,
          ai_tools: item.ai_tools,
          submitted_by: item.submitted_by,
          reviewed_by: item.reviewed_by,
          created_by: currentUser?.id ?? null,
          is_published: true,
        })
        .select('id')
        .single()

      if (insertError || !insertedResource) {
        throw new Error(insertError?.message || 'Không thể tạo học liệu chính thức trong resources.')
      }

      // Cập nhật trạng thái published trên resource_submissions
      const adminNote = (adminNotesMap[item.id] ?? '').trim() || null
      const { error: updateError } = await supabase
        .from('resource_submissions')
        .update({
          status: 'published',
          technical_checked: isExecutable ? true : isTechChecked,
          published_by: currentUser?.id ?? null,
          published_at: new Date().toISOString(),
          admin_note: adminNote,
          published_resource_id: (insertedResource as { id: string }).id,
        })
        .eq('id', item.id)

      if (updateError) {
        throw new Error(updateError.message)
      }

      setSuccessMsg(`Đã xuất bản học liệu "${item.title}" lên kho công khai.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi khi xuất bản học liệu.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleAdminStatusUpdate(
    item: AdminSubmissionItem,
    nextStatus: 'needs_revision' | 'rejected',
  ) {
    setError(null)
    setSuccessMsg(null)

    const adminNote = (adminNotesMap[item.id] ?? '').trim()
    if (!adminNote) {
      setError('Vui lòng nhập ghi chú Quản trị để người gửi biết lý do cần sửa hoặc từ chối.')
      return
    }

    setBusyId(item.id)
    const { error: updateError } = await supabase
      .from('resource_submissions')
      .update({
        status: nextStatus,
        admin_note: adminNote,
      })
      .eq('id', item.id)

    setBusyId(null)
    if (updateError) {
      setError(updateError.message)
      return
    }

    setSuccessMsg(`Đã cập nhật trạng thái "${SUBMISSION_STATUS_LABELS[nextStatus]}" cho "${item.title}".`)
    await loadData()
  }

  const contentApprovedCount = submissions.filter((s) => s.status === 'content_approved').length
  const pendingReviewCount = submissions.filter((s) => s.status === 'pending_review').length

  const filteredSubmissions = submissions.filter((item) => {
    if (statusFilter === 'active_queue') {
      if (item.status !== 'content_approved' && item.status !== 'pending_review') return false
    } else if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false
    }
    if (subjectFilter !== 'all' && item.subject_id !== subjectFilter) return false
    return true
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Duyệt kỹ thuật &amp; Xuất bản</h2>
          <p className="text-sm text-slate-600">
            Ưu tiên xuất bản các bài đã Đạt chuyên môn; hỗ trợ xử lý thẳng bài môn Tin học.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('content_approved')}
            className="cursor-pointer rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100"
          >
            Chờ xuất bản: {contentApprovedCount}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pending_review')}
            className="cursor-pointer rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
          >
            Chờ Reviewer: {pendingReviewCount}
          </button>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'active_queue' | 'all' | SubmissionStatus)
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
        >
          <option value="active_queue">Hàng chờ xử lý (Đạt chuyên môn + Chờ duyệt)</option>
          <option value="content_approved">Chỉ hiện Đạt chuyên môn – Chờ xuất bản</option>
          <option value="pending_review">Chỉ hiện Chờ duyệt chuyên môn</option>
          <option value="needs_revision">Cần chỉnh sửa</option>
          <option value="rejected">Không đạt</option>
          <option value="published">Đã công khai</option>
          <option value="all">Tất cả trạng thái</option>
        </select>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
        >
          <option value="all">Tất cả môn học</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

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
        <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tải danh sách hàng chờ...
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Không có bài gửi nào phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSubmissions.map((item) => {
            const signedUrl = signedUrls[item.id]
            const isImageFile = Boolean(item.file_mime_type?.startsWith('image/'))
            const isExecutable = item.submission_group === 'executable'
            const techChecked = Boolean(techCheckedMap[item.id])
            const isTinHoc = item.subjects?.slug === 'tin-hoc'
            const canPublish = item.status !== 'published' && (!isExecutable || techChecked)

            return (
              <article
                key={item.id}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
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
                  {isTinHoc && item.status === 'pending_review' && (
                    <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
                      Môn Tin học — Admin xử lý thẳng
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  {item.lessons?.title && (
                    <p className="mt-0.5 text-xs text-slate-500">Bài học: {item.lessons.title}</p>
                  )}
                  <p className="mt-1.5 text-sm text-slate-700">{item.description}</p>
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 sm:grid-cols-2">
                  <p>
                    <strong>Nguồn gốc:</strong> {ORIGIN_TYPE_LABELS[item.origin_type]}
                  </p>
                  <p>
                    <strong>Tác giả:</strong> {item.author_name}
                    {item.author_class
                      ? ` (${item.author_class}${item.allow_show_class ? '' : ' — ẩn lớp khi công khai'})`
                      : ''}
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
                        Ứng dụng AI:
                      </span>{' '}
                      {item.ai_tools || 'Không ghi rõ'}
                      {item.ai_process_note ? ` — ${item.ai_process_note}` : ''}
                    </p>
                  )}
                  {item.reviewer_note && (
                    <p className="sm:col-span-2 text-blue-800">
                      <strong>Nhận xét Reviewer:</strong> {item.reviewer_note}
                    </p>
                  )}
                </div>

                {/* Xem trước tệp riêng tư hoặc link ngoài */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.storage_path && (
                    <button
                      type="button"
                      onClick={() => void handleSignedPreview(item)}
                      disabled={signingId === item.id}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      {signingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Eye className="h-4 w-4 text-blue-600" />
                      )}
                      {signedUrl ? 'Làm mới link xem trước (5 phút)' : 'Xem trước tệp riêng tư'}
                    </button>
                  )}

                  {item.external_url && (
                    <a
                      href={item.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      Mở liên kết để kiểm tra
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}

                  {item.quiz_data && (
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
                        : `Xem trước đề thi (${countQuizQuestions(item.quiz_data)} câu)`}
                    </button>
                  )}
                </div>

                {item.quiz_data && expandedQuizIds[item.id] && (
                  <div className="max-h-[460px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <QuizPreviewList quizData={item.quiz_data} />
                  </div>
                )}

                {signedUrl && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    {isImageFile ? (
                      <img
                        src={signedUrl}
                        alt={item.title}
                        className="mx-auto max-h-[380px] rounded-lg object-contain"
                      />
                    ) : (
                      <a
                        href={signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
                      >
                        Mở tệp PDF trong tab mới (Signed URL 5 phút)
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}

                {item.status !== 'published' && (
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    {isExecutable && (
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                        <input
                          type="checkbox"
                          checked={techChecked}
                          onChange={(e) =>
                            setTechCheckedMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded"
                        />
                        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
                        Đã kiểm tra kỹ thuật và độ an toàn mã nguồn (bắt buộc cho nhóm Mã thực thi)
                      </label>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Ghi chú Quản trị (bắt buộc nếu trả lại / từ chối)
                      </label>
                      <input
                        type="text"
                        value={adminNotesMap[item.id] ?? ''}
                        onChange={(e) =>
                          setAdminNotesMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Ghi chú kỹ thuật hoặc phản hồi cho người gửi..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!canPublish || busyId === item.id}
                        onClick={() => void handlePublish(item)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Rocket className="h-4 w-4" />
                        )}
                        Xuất bản
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleAdminStatusUpdate(item, 'needs_revision')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 disabled:opacity-50"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Yêu cầu chỉnh sửa
                      </button>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleAdminStatusUpdate(item, 'rejected')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Không đạt
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
