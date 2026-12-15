import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  FileText,
  Link2,
  Loader2,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import {
  compressImageToWebP,
  formatFileSize,
  slugifyVietnamese,
  validateSafeUploadFile,
} from '../lib/utils'
import {
  ORIGIN_TYPE_LABELS,
  RESOURCE_TYPE_LABELS,
  type OriginType,
  type ResourceSubmission,
  type ResourceType,
  type SubmissionGroup,
} from '../types/database'

interface SubmissionFormModalProps {
  open: boolean
  onClose: () => void
  onSubmitted: () => void
  initialContext?: {
    subjectId: string
    subjectName: string
    grade: 10 | 11 | 12
    lessonId: string
    lessonTitle: string
  }
  existingSubmission?: ResourceSubmission | null
}

const GROUP_RESOURCE_TYPES: Record<SubmissionGroup, ResourceType[]> = {
  static: ['sketchnote', 'document', 'other'],
  link: ['video', 'document', 'quiz', 'other'],
  executable: ['game', 'simulation', 'interactive_app'],
}

export function SubmissionFormModal({
  open,
  onClose,
  onSubmitted,
  initialContext,
  existingSubmission,
}: SubmissionFormModalProps) {
  const { user, profile } = useAuth()

  const [submissionGroup, setSubmissionGroup] = useState<SubmissionGroup>('static')
  const [resourceType, setResourceType] = useState<ResourceType>('sketchnote')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [externalUrl, setExternalUrl] = useState('')

  const [storagePath, setStoragePath] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileMimeType, setFileMimeType] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState<string | null>(null)

  const [originType, setOriginType] = useState<OriginType>('student_self')
  const [authorName, setAuthorName] = useState('')
  const [authorClass, setAuthorClass] = useState('')
  const [allowShowClass, setAllowShowClass] = useState(true)
  const [mentorName, setMentorName] = useState('')
  const [sourceReference, setSourceReference] = useState('')
  const [isAiAssisted, setIsAiAssisted] = useState(false)
  const [aiTools, setAiTools] = useState('')
  const [aiProcessNote, setAiProcessNote] = useState('')
  const [pledgeConfirmed, setPledgeConfirmed] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return

    Promise.resolve().then(() => {
      setError(null)
      setUploadNote(null)

      if (existingSubmission) {
        setSubmissionGroup(existingSubmission.submission_group)
        setResourceType(existingSubmission.resource_type)
        setTitle(existingSubmission.title)
        setDescription(existingSubmission.description)
        setExternalUrl(existingSubmission.external_url ?? '')
        setStoragePath(existingSubmission.storage_path)
        setFileName(existingSubmission.file_name)
        setFileMimeType(existingSubmission.file_mime_type)
        setOriginType(existingSubmission.origin_type)
        setAuthorName(existingSubmission.author_name)
        setAuthorClass(existingSubmission.author_class ?? '')
        setAllowShowClass(existingSubmission.allow_show_class)
        setMentorName(existingSubmission.mentor_name ?? '')
        setSourceReference(existingSubmission.source_reference ?? '')
        setIsAiAssisted(existingSubmission.is_ai_assisted)
        setAiTools(existingSubmission.ai_tools ?? '')
        setAiProcessNote(existingSubmission.ai_process_note ?? '')
        setPledgeConfirmed(false)
      } else {
        setSubmissionGroup('static')
        setResourceType('sketchnote')
        setTitle('')
        setDescription('')
        setExternalUrl('')
        setStoragePath(null)
        setFileName(null)
        setFileMimeType(null)
        setOriginType('student_self')
        setAuthorName('')
        setAuthorClass(profile?.class_name ?? '')
        setAllowShowClass(true)
        setMentorName('')
        setSourceReference('')
        setIsAiAssisted(false)
        setAiTools('')
        setAiProcessNote('')
        setPledgeConfirmed(false)
      }
    })
  }, [open, existingSubmission, profile?.class_name])

  if (!open) return null

  function handleGroupChange(nextGroup: SubmissionGroup) {
    setSubmissionGroup(nextGroup)
    const allowedTypes = GROUP_RESOURCE_TYPES[nextGroup]
    if (!allowedTypes.includes(resourceType)) {
      setResourceType(allowedTypes[0])
    }
  }

  async function handlePrivateFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return

    setError(null)
    setUploadNote(null)

    const validation = validateSafeUploadFile(file)
    if (!validation.valid || !validation.kind) {
      setError(validation.error ?? 'Tệp không hợp lệ.')
      return
    }

    setUploading(true)
    try {
      let fileToUpload = file
      let note = `Đã tải tệp PDF (${formatFileSize(file.size)})`

      if (validation.kind === 'image') {
        const compressed = await compressImageToWebP(file, 1600, 0.82)
        if (compressed.size > 10 * 1024 * 1024) {
          setError('Ảnh sau khi nén vẫn vượt quá giới hạn 10 MB.')
          setUploading(false)
          return
        }
        fileToUpload = compressed
        note = `Đã nén WebP: ${formatFileSize(file.size)} → ${formatFileSize(compressed.size)}`
      }

      const baseSlug = slugifyVietnamese(fileToUpload.name.replace(/\.[^.]+$/, '')) || 'hoc-lieu'
      const ext = fileToUpload.name.split('.').pop()?.toLowerCase() || 'webp'
      const targetPath = `${user.id}/${Date.now()}-${baseSlug}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('submissions-private')
        .upload(targetPath, fileToUpload, {
          contentType: fileToUpload.type,
          upsert: false,
        })

      if (uploadError) {
        setError(`Không thể tải tệp lên kho riêng tư: ${uploadError.message}`)
        setUploading(false)
        return
      }

      setStoragePath(targetPath)
      setFileName(fileToUpload.name)
      setFileMimeType(fileToUpload.type)
      setUploadNote(note)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xử lý tệp tải lên.')
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return

    setError(null)

    const subjectId = existingSubmission?.subject_id ?? initialContext?.subjectId
    const grade = existingSubmission?.grade ?? initialContext?.grade ?? 11
    const lessonId = existingSubmission ? existingSubmission.lesson_id : initialContext?.lessonId ?? null

    if (!subjectId) {
      setError('Thiếu thông tin môn học.')
      return
    }
    if (!title.trim() || !description.trim()) {
      setError('Vui lòng nhập đầy đủ tiêu đề và mô tả học liệu.')
      return
    }
    if (!authorName.trim()) {
      setError('Vui lòng nhập tên tác giả hoặc nhóm thực hiện.')
      return
    }
    if (submissionGroup === 'static' && !storagePath) {
      setError('Vui lòng tải lên tệp ảnh hoặc PDF cho nhóm học liệu tĩnh.')
      return
    }
    if (submissionGroup !== 'static' && !externalUrl.trim()) {
      setError('Vui lòng nhập đường dẫn liên kết cho học liệu.')
      return
    }
    if (!pledgeConfirmed) {
      setError('Bạn cần tích xác nhận cam kết trước khi gửi.')
      return
    }

    setSubmitting(true)

    const cleanPayload = {
      subject_id: subjectId,
      lesson_id: lessonId,
      grade,
      title: title.trim(),
      description: description.trim(),
      resource_type: resourceType,
      submission_group: submissionGroup,
      external_url: submissionGroup === 'static' ? null : externalUrl.trim(),
      storage_path: submissionGroup === 'static' ? storagePath : null,
      file_name: submissionGroup === 'static' ? fileName : null,
      file_mime_type: submissionGroup === 'static' ? fileMimeType : null,
      origin_type: originType,
      author_name: authorName.trim(),
      author_class: authorClass.trim() || null,
      allow_show_class: allowShowClass,
      mentor_name: mentorName.trim() || null,
      source_reference: sourceReference.trim() || null,
      is_ai_assisted: isAiAssisted,
      ai_tools: isAiAssisted ? aiTools.trim() || null : null,
      ai_process_note: isAiAssisted ? aiProcessNote.trim() || null : null,
      pledge_confirmed: true,
    }

    const res = existingSubmission
      ? await supabase
          .from('resource_submissions')
          .update({
            ...cleanPayload,
            status: 'pending_review',
          })
          .eq('id', existingSubmission.id)
      : await supabase.from('resource_submissions').insert({
          ...cleanPayload,
          submitted_by: user.id,
        })

    setSubmitting(false)
    if (res.error) {
      setError(res.error.message)
      return
    }

    onSubmitted()
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              {existingSubmission ? 'Chỉnh sửa & Gửi lại học liệu' : 'Đóng góp học liệu mới'}
            </h2>
            {initialContext && (
              <p className="mt-0.5 text-xs text-slate-600">
                {initialContext.subjectName} • Lớp {initialContext.grade} •{' '}
                <span className="font-semibold text-slate-800">{initialContext.lessonTitle}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-5">
          {existingSubmission?.reviewer_note && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <p className="font-semibold">Nhận xét từ giáo viên thẩm định:</p>
              <p className="mt-1">{existingSubmission.reviewer_note}</p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Bước 1: Chọn nhóm sản phẩm */}
          <div className="space-y-2">
            <label className="block text-xs font-bold tracking-wide text-slate-700 uppercase">
              1. Nhóm sản phẩm *
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleGroupChange('static')}
                className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition ${
                  submissionGroup === 'static'
                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <FileText className="h-4 w-4 text-blue-600" />
                <span className="mt-1.5 text-sm font-bold text-slate-900">Nhóm tĩnh</span>
                <span className="mt-0.5 text-[11px] text-slate-600">
                  Sketchnote, ảnh WebP/PNG/JPG, PDF
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleGroupChange('link')}
                className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition ${
                  submissionGroup === 'link'
                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <Link2 className="h-4 w-4 text-emerald-600" />
                <span className="mt-1.5 text-sm font-bold text-slate-900">Nhóm liên kết</span>
                <span className="mt-0.5 text-[11px] text-slate-600">
                  YouTube, Google Drive, Canva...
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleGroupChange('executable')}
                className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition ${
                  submissionGroup === 'executable'
                    ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <Code2 className="h-4 w-4 text-violet-600" />
                <span className="mt-1.5 text-sm font-bold text-slate-900">Mã thực thi</span>
                <span className="mt-0.5 text-[11px] text-slate-600">
                  Game HTML5, mô phỏng, app tương tác
                </span>
              </button>
            </div>
          </div>

          {/* Nội dung tệp / đường dẫn theo nhóm */}
          {submissionGroup === 'static' ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Tải tệp lên kho riêng tư (chờ duyệt) *
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Ảnh tự nén WebP tối đa 1600px; chỉ nhận ảnh &amp; PDF &le; 10MB. Chặn tệp
                    .html, .js, .svg.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploading ? 'Đang tải...' : storagePath ? 'Đổi tệp khác' : 'Chọn ảnh / PDF'}
                  <input
                    type="file"
                    accept=".webp,.png,.jpg,.jpeg,.pdf,image/webp,image/png,image/jpeg,application/pdf"
                    onChange={(e) => void handlePrivateFileUpload(e)}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              </div>

              {storagePath && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {uploadNote || `Đã gắn tệp: ${fileName ?? storagePath}`}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {submissionGroup === 'executable' && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Giai đoạn 1 chỉ nhận <strong>đường dẫn chạy thử / link nguồn</strong>. Sản phẩm
                    mã thực thi sẽ đi qua 2 bước: giáo viên bộ môn kiểm tra chuyên môn và Admin kiểm
                    tra kỹ thuật, độ an toàn mã nguồn trước khi nhúng công khai.
                  </span>
                </div>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                {submissionGroup === 'executable'
                  ? 'Đường dẫn chạy thử / link nguồn (URL) *'
                  : 'Đường dẫn liên kết (YouTube, Google Drive, Canva...) *'}
              </label>
              <input
                type="url"
                required
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
          )}

          {/* Thông tin cơ bản của học liệu */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại học liệu *
              </label>
              <select
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as ResourceType)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                {GROUP_RESOURCE_TYPES[submissionGroup].map((rt) => (
                  <option key={rt} value={rt}>
                    {RESOURCE_TYPE_LABELS[rt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tiêu đề học liệu *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Sơ đồ tư duy định luật Ôm"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mô tả ngắn &amp; hướng dẫn học sinh sử dụng *
            </label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả tóm tắt nội dung kiến thức và cách học với sản phẩm này..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          {/* Bước 2: Khai báo nguồn gốc độc lập */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              2. Khai báo nguồn gốc độc lập
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nguồn gốc sản phẩm (bắt buộc chọn) *
              </label>
              <select
                value={originType}
                onChange={(e) => setOriginType(e.target.value as OriginType)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                {(Object.keys(ORIGIN_TYPE_LABELS) as OriginType[]).map((key) => (
                  <option key={key} value={key}>
                    {ORIGIN_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tác giả / Nhóm thực hiện *
                </label>
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Họ tên học sinh hoặc nhóm"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lớp (tùy chọn)
                </label>
                <input
                  type="text"
                  value={authorClass}
                  onChange={(e) => setAuthorClass(e.target.value)}
                  placeholder="Ví dụ: 11A1"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giáo viên hướng dẫn (tùy chọn)
                </label>
                <input
                  type="text"
                  value={mentorName}
                  onChange={(e) => setMentorName(e.target.value)}
                  placeholder="Tên GV hướng dẫn"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nguồn tham khảo (tùy chọn)
                </label>
                <input
                  type="text"
                  value={sourceReference}
                  onChange={(e) => setSourceReference(e.target.value)}
                  placeholder="SGK, trang web, kênh YouTube..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allowShowClass}
                onChange={(e) => setAllowShowClass(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Cho phép hiển thị tên lớp khi học liệu được xuất bản công khai
            </label>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={isAiAssisted}
                  onChange={(e) => setIsAiAssisted(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Sản phẩm có ứng dụng AI hỗ trợ
              </label>

              {isAiAssisted && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={aiTools}
                    onChange={(e) => setAiTools(e.target.value)}
                    placeholder="Công cụ AI đã dùng (vd: Gemini, Canva AI)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={aiProcessNote}
                    onChange={(e) => setAiProcessNote(e.target.value)}
                    placeholder="Ghi chú cách kiểm chứng lại kiến thức"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Cam kết bắt buộc */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs leading-relaxed text-slate-800">
            <input
              type="checkbox"
              required
              checked={pledgeConfirmed}
              onChange={(e) => setPledgeConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded"
            />
            <span>
              <strong>Cam kết:</strong> Tôi đã tự kiểm tra tính chính xác của kiến thức, không vi
              phạm bản quyền và đồng ý đưa học liệu này vào kho học liệu dạy học sau khi được duyệt.
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {existingSubmission ? 'Lưu & Gửi duyệt lại' : 'Gửi duyệt học liệu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
