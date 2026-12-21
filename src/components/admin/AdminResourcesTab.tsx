import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileJson,
  FileUp,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Rocket,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { QuizPreviewList } from '../QuizPreviewList'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  compressImageToWebP,
  formatFileSize,
  slugifyVietnamese,
  validateSafeUploadFile,
} from '../../lib/utils'
import {
  ASSESSMENT_TYPE_LABELS,
  getDefaultSubmissionGroup,
  GRADE_OPTIONS,
  ORIGIN_TYPE_LABELS,
  RESOURCE_TYPE_LABELS,
  SUBMISSION_GROUP_LABELS,
  type AssessmentType,
  type OriginType,
  type Resource,
  type ResourceType,
  type Subject,
  type SubmissionGroup,
} from '../../types/database'
import {
  countQuizQuestions,
  SAMPLE_QUIZ_JSON,
  validateQuizData,
  type QuizValidationResult,
} from '../../types/quiz'

interface LessonOption {
  id: string
  title: string
  topicTitle: string
}

interface ResourceFormState {
  subject_id: string
  grade: 10 | 11 | 12
  lesson_id: string
  title: string
  description: string
  resource_type: ResourceType
  submission_group: SubmissionGroup
  assessment_type: AssessmentType | ''
  duration_minutes: string
  semester: '' | '1' | '2'
  url: string
  origin_type: OriginType
  author_name: string
  author_class: string
  mentor_name: string
  source_reference: string
  is_ai_assisted: boolean
  ai_tools: string
  sort_order: number
  is_published: boolean
}

export function AdminResourcesTab() {
  const { user, profile } = useAuth()

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [filterSubjectId, setFilterSubjectId] = useState('all')
  const [filterGrade, setFilterGrade] = useState<'all' | '10' | '11' | '12'>('all')

  const [resources, setResources] = useState<Resource[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [lessonOptions, setLessonOptions] = useState<LessonOption[]>([])
  const [lessonsLoading, setLessonsLoading] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)

  const [quizMode, setQuizMode] = useState<'json' | 'link'>('json')
  const [quizJsonText, setQuizJsonText] = useState('')
  const [quizValidation, setQuizValidation] = useState<QuizValidationResult | null>(null)

  const [form, setForm] = useState<ResourceFormState>({
    subject_id: '',
    grade: 11,
    lesson_id: '',
    title: '',
    description: '',
    resource_type: 'sketchnote',
    submission_group: 'static',
    assessment_type: '',
    duration_minutes: '',
    semester: '',
    url: '',
    origin_type: 'teacher_authored',
    author_name: '',
    author_class: '',
    mentor_name: '',
    source_reference: '',
    is_ai_assisted: false,
    ai_tools: '',
    sort_order: 1,
    is_published: true,
  })

  useEffect(() => {
    let isMounted = true
    supabase
      .from('subjects')
      .select('id, slug, name, description, icon, sort_order, is_published')
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (!isMounted) return
        const list = (data as Subject[]) ?? []
        setSubjects(list)
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, subject_id: prev.subject_id || list[0].id }))
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const loadResources = useCallback(async () => {
    setLoading(true)
    setError(null)

    let query = supabase
      .from('resources')
      .select('*')
      .order('grade', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (filterSubjectId !== 'all') {
      query = query.eq('subject_id', filterSubjectId)
    }
    if (filterGrade !== 'all') {
      query = query.eq('grade', Number(filterGrade))
    }

    const { data, error: queryError } = await query
    if (queryError) {
      setError(queryError.message)
      setResources([])
    } else {
      setResources((data as Resource[]) ?? [])
    }
    setLoading(false)
  }, [filterSubjectId, filterGrade])

  useEffect(() => {
    void Promise.resolve().then(() => loadResources())
  }, [loadResources])

  // Tải danh sách bài học tương ứng với môn và khối đang chọn trong biểu mẫu
  useEffect(() => {
    if (!formOpen || !form.subject_id) return
    let isMounted = true

    Promise.resolve()
      .then(async () => {
        if (!isMounted) return
        setLessonsLoading(true)
        const { data } = await supabase
          .from('topics')
          .select('id, title, sort_order, lessons(id, title, sort_order)')
          .eq('subject_id', form.subject_id)
          .eq('grade', form.grade)
          .order('sort_order', { ascending: true })

        if (!isMounted) return
        const options: LessonOption[] = []
        for (const topic of (data as Array<{
          id: string
          title: string
          lessons: Array<{ id: string; title: string; sort_order: number }>
        }>) ?? []) {
          const sortedLessons = [...(topic.lessons ?? [])].sort(
            (a, b) => a.sort_order - b.sort_order,
          )
          for (const lesson of sortedLessons) {
            options.push({
              id: lesson.id,
              title: lesson.title,
              topicTitle: topic.title,
            })
          }
        }
        setLessonOptions(options)
        setLessonsLoading(false)
      })
      .catch(() => {
        if (!isMounted) return
        setLessonsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [formOpen, form.subject_id, form.grade])

  function openCreate() {
    const defaultSubjectId =
      filterSubjectId !== 'all' ? filterSubjectId : subjects[0]?.id ?? ''
    const defaultGrade: 10 | 11 | 12 =
      filterGrade === '10' || filterGrade === '12' ? Number(filterGrade) as 10 | 12 : 11

    setEditingId(null)
    setUploadStatus(null)
    setPendingFile(null)
    setQuizMode('json')
    setQuizJsonText('')
    setQuizValidation(null)
    setSuccessMsg(null)
    setError(null)
    setForm({
      subject_id: defaultSubjectId,
      grade: defaultGrade,
      lesson_id: '',
      title: '',
      description: '',
      resource_type: 'sketchnote',
      submission_group: 'static',
      assessment_type: '',
      duration_minutes: '',
      semester: '',
      url: '',
      origin_type: 'teacher_authored',
      author_name: '',
      author_class: '',
      mentor_name: '',
      source_reference: '',
      is_ai_assisted: false,
      ai_tools: '',
      sort_order: resources.length + 1,
      is_published: true,
    })
    setFormOpen(true)
  }

  function openEdit(item: Resource) {
    setEditingId(item.id)
    setUploadStatus(null)
    setPendingFile(null)
    setSuccessMsg(null)
    setError(null)

    if (item.resource_type === 'quiz' && item.quiz_data) {
      const formattedJson = JSON.stringify(item.quiz_data, null, 2)
      setQuizMode('json')
      setQuizJsonText(formattedJson)
      setQuizValidation(validateQuizData(formattedJson))
    } else {
      setQuizMode('link')
      setQuizJsonText('')
      setQuizValidation(null)
    }

    setForm({
      subject_id: item.subject_id,
      grade: item.grade,
      lesson_id: item.lesson_id ?? '',
      title: item.title,
      description: item.description ?? '',
      resource_type: item.resource_type,
      submission_group: item.submission_group,
      assessment_type: item.assessment_type ?? '',
      duration_minutes: item.duration_minutes ? String(item.duration_minutes) : '',
      semester: item.semester ? (String(item.semester) as '1' | '2') : '',
      url: item.url ?? '',
      origin_type: item.origin_type,
      author_name: item.author_name ?? '',
      author_class: item.author_class ?? '',
      mentor_name: item.mentor_name ?? '',
      source_reference: item.source_reference ?? '',
      is_ai_assisted: item.is_ai_assisted,
      ai_tools: item.ai_tools ?? '',
      sort_order: item.sort_order,
      is_published: item.is_published,
    })
    setFormOpen(true)
  }

  function handleFillSampleQuiz() {
    setError(null)
    setQuizJsonText(SAMPLE_QUIZ_JSON)
    setQuizValidation(null)
  }

  async function handleImportQuizJsonFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    try {
      const content = await file.text()
      setQuizJsonText(content)
      setQuizValidation(null)
    } catch {
      setError('Không thể đọc tệp .json từ máy.')
    }
  }

  function handleValidateAndPreviewQuiz() {
    setError(null)
    const result = validateQuizData(quizJsonText)
    setQuizValidation(result)
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    setUploadStatus(null)

    const check = validateSafeUploadFile(file)
    if (!check.valid || !check.kind) {
      setError(check.error ?? 'Tệp không hợp lệ.')
      return
    }

    setUploading(true)
    try {
      let fileToUpload = file
      let note = `Tải PDF (${formatFileSize(file.size)})`

      if (check.kind === 'image') {
        const compressed = await compressImageToWebP(file, 1600, 0.82)
        fileToUpload = compressed
        note = `Đã nén WebP: ${formatFileSize(file.size)} → ${formatFileSize(compressed.size)}`
      }

      // Khi thêm mới: giữ tệp đã nén trong bộ nhớ để đẩy đúng kho (submissions-private hoặc materials-public) tùy nút chọn
      if (!editingId) {
        setPendingFile(fileToUpload)
        setForm((prev) => ({
          ...prev,
          submission_group: 'static',
        }))
        setUploadStatus(`${note} — Sẵn sàng tải lên khi lưu.`)
        setUploading(false)
        return
      }

      const subjectFolder = form.subject_id || 'chung'
      const safeName = slugifyVietnamese(fileToUpload.name.replace(/\.[^.]+$/, '')) || 'file'
      const ext = fileToUpload.name.split('.').pop()?.toLowerCase() || 'webp'
      const storagePath = `resources/${subjectFolder}/${Date.now()}-${safeName}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('materials-public')
        .upload(storagePath, fileToUpload, {
          contentType: fileToUpload.type,
          upsert: false,
        })

      if (uploadError) {
        setError(`Lỗi tải lên Storage: ${uploadError.message}`)
        setUploading(false)
        return
      }

      const { data: publicUrlData } = supabase.storage
        .from('materials-public')
        .getPublicUrl(storagePath)

      setForm((prev) => ({
        ...prev,
        url: publicUrlData.publicUrl,
        submission_group: 'static',
      }))
      setUploadStatus(`${note} — Đã tải lên kho công khai.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý tệp tải lên.')
    } finally {
      setUploading(false)
    }
  }

  async function saveResourceWithFlow(flow: 'publish_now' | 'submit_review') {
    if (!form.subject_id || !form.title.trim()) {
      setError('Vui lòng chọn môn học và nhập tiêu đề học liệu.')
      return
    }

    const isQuiz = form.resource_type === 'quiz'
    const isQuizJsonMode = isQuiz && quizMode === 'json'
    let validatedQuizPayload = null

    if (isQuizJsonMode) {
      const check = validateQuizData(quizJsonText)
      setQuizValidation(check)
      if (!check.valid || !check.data) {
        setError('Dữ liệu JSON đề kiểm tra chưa hợp lệ. Vui lòng xem lỗi chi tiết bên dưới.')
        return
      }
      validatedQuizPayload = check.data
    } else if (!pendingFile && !form.url.trim()) {
      setError('Vui lòng nhập đường dẫn học liệu hoặc chọn tệp ảnh/PDF để tải lên.')
      return
    }

    const durationNum = form.duration_minutes.trim() ? Number(form.duration_minutes) : null

    if (isQuiz && durationNum !== null && (!Number.isFinite(durationNum) || durationNum <= 0)) {
      setError('Thời lượng làm bài phải là số phút lớn hơn 0.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccessMsg(null)

    try {
      if (flow === 'submit_review' && !editingId) {
        if (!user?.id) {
          throw new Error('Không xác định được tài khoản đang đăng nhập.')
        }

        let storagePath: string | null = null
        let fileName: string | null = null
        let fileMimeType: string | null = null

        if (pendingFile && !isQuizJsonMode) {
          const safeName = slugifyVietnamese(pendingFile.name.replace(/\.[^.]+$/, '')) || 'hoc-lieu'
          const ext = pendingFile.name.split('.').pop()?.toLowerCase() || 'webp'
          const targetPath = `${user.id}/${Date.now()}-${safeName}.${ext}`

          const { error: uploadError } = await supabase.storage
            .from('submissions-private')
            .upload(targetPath, pendingFile, {
              contentType: pendingFile.type,
              upsert: false,
            })

          if (uploadError) {
            throw new Error(`Lỗi tải tệp lên kho riêng tư: ${uploadError.message}`)
          }

          storagePath = targetPath
          fileName = pendingFile.name
          fileMimeType = pendingFile.type
        }

        const { error: insertSubError } = await supabase.from('resource_submissions').insert({
          submitted_by: user.id,
          subject_id: form.subject_id,
          lesson_id: form.lesson_id || null,
          grade: form.grade,
          title: form.title.trim(),
          description: form.description.trim() || form.title.trim(),
          resource_type: form.resource_type,
          submission_group: isQuizJsonMode
            ? 'link'
            : pendingFile
              ? 'static'
              : form.submission_group,
          assessment_type: isQuiz && form.assessment_type ? form.assessment_type : null,
          duration_minutes: isQuiz ? durationNum : null,
          semester: isQuiz && form.semester ? (Number(form.semester) as 1 | 2) : null,
          external_url: isQuizJsonMode || storagePath ? null : form.url.trim(),
          quiz_data: isQuizJsonMode ? validatedQuizPayload : null,
          storage_path: storagePath,
          file_name: fileName,
          file_mime_type: fileMimeType,
          origin_type: form.origin_type,
          author_name: form.author_name.trim() || profile?.full_name || 'Giáo viên biên soạn',
          author_class: form.author_class.trim() || null,
          mentor_name: form.mentor_name.trim() || null,
          source_reference: form.source_reference.trim() || null,
          is_ai_assisted: form.is_ai_assisted,
          ai_tools: form.is_ai_assisted ? form.ai_tools.trim() || null : null,
          pledge_confirmed: true,
        })

        if (insertSubError) {
          throw new Error(insertSubError.message)
        }

        setSaving(false)
        setFormOpen(false)
        setPendingFile(null)
        setSuccessMsg(
          `Đã gửi "${form.title.trim()}" cho Reviewer thẩm định chuyên môn (xem trong tab Duyệt & Xuất bản hoặc trang Duyệt bài).`,
        )
        return
      }

      // Luồng A: Lưu / Xuất bản trực tiếp trên bảng resources
      let finalUrl: string | null = isQuizJsonMode ? null : form.url.trim() || null
      if (pendingFile && !isQuizJsonMode) {
        const subjectFolder = form.subject_id || 'chung'
        const safeName = slugifyVietnamese(pendingFile.name.replace(/\.[^.]+$/, '')) || 'file'
        const ext = pendingFile.name.split('.').pop()?.toLowerCase() || 'webp'
        const storagePath = `resources/${subjectFolder}/${Date.now()}-${safeName}.${ext}`

        const { error: uploadError } = await supabase.storage
          .from('materials-public')
          .upload(storagePath, pendingFile, {
            contentType: pendingFile.type,
            upsert: false,
          })

        if (uploadError) {
          throw new Error(`Lỗi tải lên Storage: ${uploadError.message}`)
        }

        const { data: publicUrlData } = supabase.storage
          .from('materials-public')
          .getPublicUrl(storagePath)
        finalUrl = publicUrlData.publicUrl
      }

      const payload = {
        subject_id: form.subject_id,
        grade: form.grade,
        lesson_id: form.lesson_id || null,
        title: form.title.trim(),
        description: form.description.trim() || null,
        resource_type: form.resource_type,
        submission_group: isQuizJsonMode
          ? 'link'
          : pendingFile
            ? 'static'
            : form.submission_group,
        assessment_type: isQuiz && form.assessment_type ? form.assessment_type : null,
        duration_minutes: isQuiz ? durationNum : null,
        semester: isQuiz && form.semester ? (Number(form.semester) as 1 | 2) : null,
        url: finalUrl,
        quiz_data: isQuizJsonMode ? validatedQuizPayload : null,
        origin_type: form.origin_type,
        author_name: form.author_name.trim() || null,
        author_class: form.author_class.trim() || null,
        mentor_name: form.mentor_name.trim() || null,
        source_reference: form.source_reference.trim() || null,
        is_ai_assisted: form.is_ai_assisted,
        ai_tools: form.is_ai_assisted ? form.ai_tools.trim() || null : null,
        sort_order: Number(form.sort_order) || 0,
        is_published: form.is_published,
        ...(editingId ? {} : { created_by: user?.id ?? null }),
      }

      const res = editingId
        ? await supabase.from('resources').update(payload).eq('id', editingId)
        : await supabase.from('resources').insert(payload)

      if (res.error) {
        throw new Error(res.error.message)
      }

      setSaving(false)
      setFormOpen(false)
      setPendingFile(null)
      setSuccessMsg(
        editingId
          ? `Đã cập nhật học liệu "${form.title.trim()}".`
          : `Đã xuất bản học liệu "${form.title.trim()}".`,
      )
      await loadResources()
    } catch (err) {
      setSaving(false)
      setError(err instanceof Error ? err.message : 'Không thể lưu học liệu.')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    await saveResourceWithFlow('publish_now')
  }

  async function handleTogglePublish(item: Resource) {
    const { error: updateError } = await supabase
      .from('resources')
      .update({ is_published: !item.is_published })
      .eq('id', item.id)

    if (updateError) {
      setError(updateError.message)
      return
    }
    await loadResources()
  }

  async function handleDelete(item: Resource) {
    if (!window.confirm(`Xóa học liệu "${item.title}"?`)) return
    const { error: deleteError } = await supabase.from('resources').delete().eq('id', item.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    await loadResources()
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]))
  const selectedSubjectSlug =
    subjects.find((s) => s.id === form.subject_id)?.slug?.toLowerCase() ?? ''
  const isTinHocSelected = selectedSubjectSlug === 'tin-hoc'
  const recommendPublishNow = isTinHocSelected && !form.is_ai_assisted
  const recommendReview = Boolean(form.subject_id) && !recommendPublishNow

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Lọc theo môn</label>
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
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

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Lọc theo khối</label>
            <select
              value={filterGrade}
              onChange={(e) => setFilterGrade(e.target.value as 'all' | '10' | '11' | '12')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
            >
              <option value="all">Tất cả khối</option>
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={String(g)}>
                  Lớp {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Thêm học liệu chính thức
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Biểu mẫu thêm / sửa học liệu (hỗ trợ cả 2 luồng) */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-5 rounded-2xl border border-blue-200 bg-blue-50/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? 'Chỉnh sửa học liệu (Luồng A)' : 'Thêm học liệu mới (Luồng A / Luồng B)'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Môn - Khối - Bài học */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Môn học *</label>
              <select
                required
                value={form.subject_id}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    subject_id: e.target.value,
                    lesson_id: '',
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Khối lớp *</label>
              <select
                value={form.grade}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    grade: Number(e.target.value) as 10 | 11 | 12,
                    lesson_id: '',
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Gắn vào bài học {lessonsLoading ? '(đang tải...)' : ''}
              </label>
              <select
                value={form.lesson_id}
                onChange={(e) => setForm((prev) => ({ ...prev, lesson_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="">Không gắn bài học (đề cấp môn)</option>
                {lessonOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.topicTitle} → {opt.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tiêu đề, mô tả, loại học liệu */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tiêu đề học liệu *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ví dụ: Sketchnote Dao động điều hòa"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Loại học liệu *
                </label>
                <select
                  value={form.resource_type}
                  onChange={(e) => {
                    const nextType = e.target.value as ResourceType
                    if (nextType === 'quiz' && form.resource_type !== 'quiz') {
                      setQuizMode('json')
                      setQuizValidation(null)
                    }
                    setForm((prev) => ({
                      ...prev,
                      resource_type: nextType,
                      submission_group: editingId
                        ? prev.submission_group
                        : getDefaultSubmissionGroup(nextType),
                    }))
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  {(Object.keys(RESOURCE_TYPE_LABELS) as ResourceType[]).map((key) => (
                    <option key={key} value={key}>
                      {RESOURCE_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nhóm kỹ thuật *
                </label>
                <select
                  value={form.submission_group}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      submission_group: e.target.value as SubmissionGroup,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  {(Object.keys(SUBMISSION_GROUP_LABELS) as SubmissionGroup[]).map((key) => (
                    <option key={key} value={key}>
                      {SUBMISSION_GROUP_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả ngắn</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Ghi chú ngắn giúp học sinh biết cách sử dụng học liệu..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>

          {/* Thông tin dành riêng cho Bài kiểm tra (quiz) */}
          {form.resource_type === 'quiz' && (
            <div className="space-y-4 rounded-xl border border-blue-200 bg-white p-4">
              {/* Chọn Hình thức đề */}
              <div>
                <label className="mb-2 block text-xs font-bold tracking-wide text-slate-700 uppercase">
                  Hình thức đề kiểm tra *
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuizMode('json')
                      setError(null)
                    }}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      quizMode === 'json'
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        quizMode === 'json'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                    >
                      <FileJson className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">
                          Thi trực tiếp trên web (JSON)
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <Sparkles className="h-2.5 w-2.5" />
                          Khuyên dùng
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Chấm điểm tự động theo cấu trúc THPT (4 lựa chọn, Đúng/Sai, Trả lời ngắn)
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuizMode('link')
                      setError(null)
                    }}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      quizMode === 'link'
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        quizMode === 'link'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                    >
                      <Link2 className="h-4 w-4" />
                    </span>
                    <div>
                      <span className="text-sm font-bold text-slate-900">
                        Liên kết ngoài (Google Forms / PDF)
                      </span>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Dán đường link Google Forms, file PDF hoặc đề trực tuyến có sẵn
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Loại kiểm tra
                  </label>
                  <select
                    value={form.assessment_type}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        assessment_type: e.target.value as AssessmentType | '',
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <option value="">-- Chọn loại đề --</option>
                    {(Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]).map((key) => (
                      <option key={key} value={key}>
                        {ASSESSMENT_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Thời lượng (phút)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.duration_minutes}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, duration_minutes: e.target.value }))
                    }
                    placeholder="Ví dụ: 15 hoặc 45"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Học kì</label>
                  <select
                    value={form.semester}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, semester: e.target.value as '' | '1' | '2' }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <option value="">Cả năm / Không phân kì</option>
                    <option value="1">Học kì 1</option>
                    <option value="2">Học kì 2</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Khung soạn JSON đề thi trực tiếp hoặc ô URL/Upload */}
          {form.resource_type === 'quiz' && quizMode === 'json' ? (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Nội dung bộ câu hỏi chuẩn JSON *
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleFillSampleQuiz}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <FileJson className="h-3.5 w-3.5 text-blue-600" />
                    Điền JSON mẫu
                  </button>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <FileUp className="h-3.5 w-3.5 text-violet-600" />
                    Tải file .json từ máy
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void handleImportQuizJsonFile(e)}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleValidateAndPreviewQuiz}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Kiểm tra &amp; Xem trước
                  </button>
                </div>
              </div>

              <textarea
                rows={10}
                value={quizJsonText}
                onChange={(e) => {
                  setQuizJsonText(e.target.value)
                  if (quizValidation) setQuizValidation(null)
                }}
                spellCheck={false}
                placeholder='Dán mã JSON đề kiểm tra vào đây (gồm mảng "sections") hoặc bấm "Điền JSON mẫu" để xem cấu trúc chuẩn...'
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              />

              {quizValidation && !quizValidation.valid && (
                <div className="space-y-1.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  <p className="flex items-center gap-1.5 font-bold text-red-900">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    Phát hiện {quizValidation.errors.length} lỗi trong JSON đề kiểm tra:
                  </p>
                  <ul className="list-disc space-y-1 pl-5">
                    {quizValidation.errors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {quizValidation && quizValidation.valid && quizValidation.data && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      Hợp lệ: {quizValidation.sectionCount} phần — {quizValidation.totalQuestions}{' '}
                      câu hỏi
                    </span>
                  </div>

                  <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <QuizPreviewList quizData={quizValidation.data} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Đường dẫn hoặc Tải tệp lên materials-public */
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Đường dẫn học liệu (URL) hoặc tải ảnh/PDF lên kho công khai *
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploading ? 'Đang xử lý & tải lên...' : 'Tải ảnh (tự nén WebP) / PDF'}
                  <input
                    type="file"
                    accept=".webp,.png,.jpg,.jpeg,.pdf,image/webp,image/png,image/jpeg,application/pdf"
                    onChange={(e) => void handleFileUpload(e)}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              </div>

              <input
                type="url"
                required={!pendingFile}
                value={form.url}
                onChange={(e) => {
                  setPendingFile(null)
                  setForm((prev) => ({ ...prev, url: e.target.value }))
                }}
                placeholder={
                  pendingFile
                    ? `Đã chọn tệp: ${pendingFile.name} (hoặc nhập URL để thay thế)`
                    : 'https://... (YouTube, Google Drive, Google Forms, HTML5 URL hoặc link Storage)'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />

              {pendingFile && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                  <span>
                    Tệp chờ tải lên: <strong>{pendingFile.name}</strong> (
                    {formatFileSize(pendingFile.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFile(null)
                      setUploadStatus(null)
                    }}
                    className="cursor-pointer font-semibold text-red-600 hover:underline"
                  >
                    Bỏ chọn tệp
                  </button>
                </div>
              )}

              {uploadStatus && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {uploadStatus}
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                Ảnh Sketchnote/sơ đồ tự động nén sang WebP (chiều ngang tối đa 1600px, chất lượng
                0.82) trước khi tải lên bucket <code>materials-public</code>. Chặn tải trực tiếp tệp{' '}
                <code>.html</code>, <code>.js</code>, <code>.svg</code>.
              </p>
            </div>
          )}

          {/* Khai báo nguồn gốc độc lập & AI */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h4 className="text-xs font-bold tracking-wide text-slate-600 uppercase">
              Khai báo nguồn gốc độc lập
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nguồn gốc học liệu *
                </label>
                <select
                  value={form.origin_type}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, origin_type: e.target.value as OriginType }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {(Object.keys(ORIGIN_TYPE_LABELS) as OriginType[]).map((key) => (
                    <option key={key} value={key}>
                      {ORIGIN_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tác giả / Nhóm thực hiện
                </label>
                <input
                  type="text"
                  value={form.author_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, author_name: e.target.value }))}
                  placeholder="Ví dụ: Nguyễn Văn A hoặc Nhóm 2"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lớp (nếu là HS)
                </label>
                <input
                  type="text"
                  value={form.author_class}
                  onChange={(e) => setForm((prev) => ({ ...prev, author_class: e.target.value }))}
                  placeholder="Ví dụ: 11A1"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giáo viên hướng dẫn
                </label>
                <input
                  type="text"
                  value={form.mentor_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, mentor_name: e.target.value }))}
                  placeholder="Tên GV hướng dẫn (nếu có)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nguồn tham khảo (nếu là học liệu tham khảo)
              </label>
              <input
                type="text"
                value={form.source_reference}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, source_reference: e.target.value }))
                }
                placeholder="Ví dụ: PhET Colorado, kênh YouTube..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.is_ai_assisted}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, is_ai_assisted: e.target.checked }))
                  }
                  className="h-4 w-4 rounded"
                />
                Có ứng dụng AI trong quá trình tạo
              </label>

              {form.is_ai_assisted && (
                <input
                  type="text"
                  value={form.ai_tools}
                  onChange={(e) => setForm((prev) => ({ ...prev, ai_tools: e.target.value }))}
                  placeholder="Công cụ AI đã dùng (vd: Gemini, ChatGPT, Canva AI)"
                  className="min-w-[260px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm"
                />
              )}
            </div>
          </div>

          {/* Thứ tự & Xuất bản */}
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Thứ tự</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sort_order: Number(e.target.value) || 0 }))
                }
                className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_published: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Xuất bản công khai ngay
            </label>
          </div>

          {!editingId && (recommendReview || recommendPublishNow) && (
            <div
              className={`rounded-xl border p-3 text-xs font-medium ${
                recommendReview
                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {recommendReview
                ? 'Gợi ý Luồng B: Học liệu thuộc các môn cần thẩm định hoặc sản phẩm có ứng dụng AI nên bấm "Gửi Reviewer thẩm định" chuyên môn trước khi xuất bản.'
                : 'Gợi ý Luồng A: Học liệu thuộc chuyên môn Tin học (không đánh dấu sản phẩm AI) có thể bấm "Xuất bản ngay".'}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {editingId ? (
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu cập nhật
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => void saveResourceWithFlow('submit_review')}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                    recommendReview
                      ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/30 hover:bg-blue-700'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Gửi Reviewer thẩm định
                  {recommendReview && (
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                      Khuyên dùng
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => void saveResourceWithFlow('publish_now')}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                    recommendPublishNow
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-600/30 hover:bg-emerald-700'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
                  Xuất bản ngay
                  {recommendPublishNow && (
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                      Khuyên dùng
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {/* Danh sách học liệu */}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tải danh sách học liệu...
        </div>
      ) : resources.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Chưa có học liệu nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-3">
          {resources.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                    {subjectMap.get(item.subject_id) ?? 'Môn học'} • Lớp {item.grade}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {RESOURCE_TYPE_LABELS[item.resource_type]}
                  </span>
                  {item.resource_type === 'quiz' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        item.quiz_data
                          ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.quiz_data
                        ? `Thi trực tiếp (${countQuizQuestions(item.quiz_data)} câu)`
                        : 'Link ngoài'}
                    </span>
                  )}
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    #{item.sort_order}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      item.is_published
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {item.is_published ? 'Đang hiện' : 'Đang ẩn'}
                  </span>
                </div>

                <h3 className="mt-1.5 truncate font-bold text-slate-900">{item.title}</h3>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {item.url || (item.quiz_data ? 'Đề thi trực tiếp trên web (JSON)' : '')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleTogglePublish(item)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {item.is_published ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Ẩn
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Hiện
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
