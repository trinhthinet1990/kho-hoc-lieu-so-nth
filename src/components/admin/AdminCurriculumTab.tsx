import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { slugifyVietnamese } from '../../lib/utils'
import { GRADE_OPTIONS, type Lesson, type Subject, type Topic } from '../../types/database'

interface TopicWithLessons extends Topic {
  lessons: Lesson[]
}

export function AdminCurriculumTab() {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [selectedSubjectId, setSelectedSubjectId] = useState('')
  const [grade, setGrade] = useState<10 | 11 | 12>(11)

  const [topics, setTopics] = useState<TopicWithLessons[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Biểu mẫu Chủ đề (Topic)
  const [topicFormOpen, setTopicFormOpen] = useState(false)
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null)
  const [topicSlugTouched, setTopicSlugTouched] = useState(false)
  const [topicForm, setTopicForm] = useState({
    title: '',
    slug: '',
    description: '',
    sort_order: 1,
    is_published: true,
  })

  // Biểu mẫu Bài học (Lesson)
  const [lessonFormTopicId, setLessonFormTopicId] = useState<string | null>(null)
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null)
  const [lessonSlugTouched, setLessonSlugTouched] = useState(false)
  const [lessonForm, setLessonForm] = useState({
    title: '',
    slug: '',
    summary: '',
    sort_order: 1,
    is_published: true,
  })

  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let isMounted = true
    supabase
      .from('subjects')
      .select('id, slug, name, description, icon, sort_order, is_published')
      .order('sort_order', { ascending: true })
      .then(({ data, error: queryError }) => {
        if (!isMounted) return
        if (queryError) {
          setError(queryError.message)
          setLoading(false)
          return
        }
        const list = (data as Subject[]) ?? []
        setSubjects(list)
        if (list.length > 0) {
          setSelectedSubjectId((prev) => prev || list[0].id)
        } else {
          setLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const loadCurriculum = useCallback(async () => {
    if (!selectedSubjectId) {
      setTopics([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)

    const { data, error: queryError } = await supabase
      .from('topics')
      .select(
        'id, subject_id, grade, slug, title, description, sort_order, is_published, lessons(id, topic_id, slug, title, summary, sort_order, is_published)',
      )
      .eq('subject_id', selectedSubjectId)
      .eq('grade', grade)
      .order('sort_order', { ascending: true })

    if (queryError) {
      setError(queryError.message)
      setTopics([])
    } else {
      const list = ((data as TopicWithLessons[]) ?? []).map((t) => ({
        ...t,
        lessons: [...(t.lessons ?? [])].sort((a, b) => a.sort_order - b.sort_order),
      }))
      setTopics(list)
    }
    setLoading(false)
  }, [selectedSubjectId, grade])

  useEffect(() => {
    if (!selectedSubjectId) return
    void Promise.resolve().then(() => loadCurriculum())
  }, [loadCurriculum, selectedSubjectId])

  function openCreateTopic() {
    setEditingTopicId(null)
    setTopicSlugTouched(false)
    setTopicForm({
      title: '',
      slug: '',
      description: '',
      sort_order: topics.length + 1,
      is_published: true,
    })
    setTopicFormOpen(true)
  }

  function openEditTopic(topic: Topic) {
    setEditingTopicId(topic.id)
    setTopicSlugTouched(true)
    setTopicForm({
      title: topic.title,
      slug: topic.slug,
      description: topic.description ?? '',
      sort_order: topic.sort_order,
      is_published: topic.is_published,
    })
    setTopicFormOpen(true)
  }

  async function handleSaveTopic(e: FormEvent) {
    e.preventDefault()
    if (!selectedSubjectId || !topicForm.title.trim()) return

    const cleanSlug = slugifyVietnamese(topicForm.slug || topicForm.title)
    if (!cleanSlug) {
      setError('Slug chủ đề không hợp lệ.')
      return
    }

    setSaving(true)
    setError(null)

    const payload = {
      subject_id: selectedSubjectId,
      grade,
      title: topicForm.title.trim(),
      slug: cleanSlug,
      description: topicForm.description.trim() || null,
      sort_order: Number(topicForm.sort_order) || 0,
      is_published: topicForm.is_published,
    }

    const res = editingTopicId
      ? await supabase.from('topics').update(payload).eq('id', editingTopicId)
      : await supabase.from('topics').insert(payload)

    setSaving(false)
    if (res.error) {
      setError(res.error.message)
      return
    }
    setTopicFormOpen(false)
    await loadCurriculum()
  }

  async function handleToggleTopicPublish(topic: Topic) {
    const { error: updateError } = await supabase
      .from('topics')
      .update({ is_published: !topic.is_published })
      .eq('id', topic.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    await loadCurriculum()
  }

  async function handleDeleteTopic(topic: Topic) {
    if (!window.confirm(`Xóa chủ đề "${topic.title}" và toàn bộ bài học bên trong?`)) return
    const { error: deleteError } = await supabase.from('topics').delete().eq('id', topic.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    await loadCurriculum()
  }

  function openCreateLesson(topic: TopicWithLessons) {
    setLessonFormTopicId(topic.id)
    setEditingLessonId(null)
    setLessonSlugTouched(false)
    setLessonForm({
      title: '',
      slug: '',
      summary: '',
      sort_order: topic.lessons.length + 1,
      is_published: true,
    })
  }

  function openEditLesson(lesson: Lesson) {
    setLessonFormTopicId(lesson.topic_id)
    setEditingLessonId(lesson.id)
    setLessonSlugTouched(true)
    setLessonForm({
      title: lesson.title,
      slug: lesson.slug,
      summary: lesson.summary ?? '',
      sort_order: lesson.sort_order,
      is_published: lesson.is_published,
    })
  }

  async function handleSaveLesson(e: FormEvent) {
    e.preventDefault()
    if (!lessonFormTopicId || !lessonForm.title.trim()) return

    const cleanSlug = slugifyVietnamese(lessonForm.slug || lessonForm.title)
    if (!cleanSlug) {
      setError('Slug bài học không hợp lệ.')
      return
    }

    setSaving(true)
    setError(null)

    const payload = {
      topic_id: lessonFormTopicId,
      title: lessonForm.title.trim(),
      slug: cleanSlug,
      summary: lessonForm.summary.trim() || null,
      sort_order: Number(lessonForm.sort_order) || 0,
      is_published: lessonForm.is_published,
    }

    const res = editingLessonId
      ? await supabase.from('lessons').update(payload).eq('id', editingLessonId)
      : await supabase.from('lessons').insert(payload)

    setSaving(false)
    if (res.error) {
      setError(res.error.message)
      return
    }
    setLessonFormTopicId(null)
    setEditingLessonId(null)
    await loadCurriculum()
  }

  async function handleToggleLessonPublish(lesson: Lesson) {
    const { error: updateError } = await supabase
      .from('lessons')
      .update({ is_published: !lesson.is_published })
      .eq('id', lesson.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    await loadCurriculum()
  }

  async function handleDeleteLesson(lesson: Lesson) {
    if (!window.confirm(`Xóa bài học "${lesson.title}"?`)) return
    const { error: deleteError } = await supabase.from('lessons').delete().eq('id', lesson.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    await loadCurriculum()
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Chọn môn học</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 outline-none focus:border-blue-500"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {!s.is_published ? '(đang ẩn)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-600">Chọn khối lớp</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {GRADE_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold ${
                    grade === g ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Lớp {g}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateTopic}
          disabled={!selectedSubjectId}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Thêm chủ đề / chương
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Biểu mẫu Chủ đề */}
      {topicFormOpen && (
        <form
          onSubmit={(e) => void handleSaveTopic(e)}
          className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {editingTopicId ? 'Chỉnh sửa chủ đề' : `Thêm chủ đề mới (Lớp ${grade})`}
            </h3>
            <button
              type="button"
              onClick={() => setTopicFormOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên chủ đề / chương *
              </label>
              <input
                type="text"
                required
                value={topicForm.title}
                onChange={(e) => {
                  const val = e.target.value
                  setTopicForm((prev) => ({
                    ...prev,
                    title: val,
                    slug: topicSlugTouched ? prev.slug : slugifyVietnamese(val),
                  }))
                }}
                placeholder="Ví dụ: Chương 1. Dao động"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Slug *</label>
              <input
                type="text"
                required
                value={topicForm.slug}
                onChange={(e) => {
                  setTopicSlugTouched(true)
                  setTopicForm((prev) => ({ ...prev, slug: e.target.value }))
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả</label>
            <input
              type="text"
              value={topicForm.description}
              onChange={(e) => setTopicForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Thứ tự</label>
              <input
                type="number"
                value={topicForm.sort_order}
                onChange={(e) =>
                  setTopicForm((prev) => ({ ...prev, sort_order: Number(e.target.value) || 0 }))
                }
                className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={topicForm.is_published}
                onChange={(e) =>
                  setTopicForm((prev) => ({ ...prev, is_published: e.target.checked }))
                }
                className="h-4 w-4 rounded"
              />
              Xuất bản công khai
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu chủ đề
            </button>
            <button
              type="button"
              onClick={() => setTopicFormOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {/* Danh sách Chủ đề & Bài học */}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tải chương trình...
        </div>
      ) : topics.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Chưa có chủ đề nào cho môn và khối đã chọn. Hãy bấm &ldquo;+ Thêm chủ đề / chương&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
          {topics.map((topic) => (
            <div
              key={topic.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
            >
              <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{topic.title}</h3>
                    <span className="rounded bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200">
                      #{topic.sort_order}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        topic.is_published
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {topic.is_published ? 'Đang hiện' : 'Đang ẩn'}
                    </span>
                  </div>
                  {topic.description && (
                    <p className="mt-1 text-xs text-slate-600">{topic.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreateLesson(topic)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm bài học
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleTopicPublish(topic)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {topic.is_published ? (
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
                    onClick={() => openEditTopic(topic)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTopic(topic)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
              </div>

              {/* Biểu mẫu thêm / sửa bài học ngay trong chủ đề */}
              {lessonFormTopicId === topic.id && (
                <form
                  onSubmit={(e) => void handleSaveLesson(e)}
                  className="space-y-3 border-b border-blue-200 bg-blue-50/40 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">
                      {editingLessonId ? 'Sửa bài học' : `Thêm bài học vào "${topic.title}"`}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setLessonFormTopicId(null)}
                      className="cursor-pointer rounded p-1 text-slate-500 hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={lessonForm.title}
                      onChange={(e) => {
                        const val = e.target.value
                        setLessonForm((prev) => ({
                          ...prev,
                          title: val,
                          slug: lessonSlugTouched ? prev.slug : slugifyVietnamese(val),
                        }))
                      }}
                      placeholder="Tên bài học *"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      required
                      value={lessonForm.slug}
                      onChange={(e) => {
                        setLessonSlugTouched(true)
                        setLessonForm((prev) => ({ ...prev, slug: e.target.value }))
                      }}
                      placeholder="Slug bài học *"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={lessonForm.summary}
                    onChange={(e) =>
                      setLessonForm((prev) => ({ ...prev, summary: e.target.value }))
                    }
                    placeholder="Tóm tắt ngắn gọn nội dung hoặc mục tiêu bài học..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600">Thứ tự:</span>
                      <input
                        type="number"
                        value={lessonForm.sort_order}
                        onChange={(e) =>
                          setLessonForm((prev) => ({
                            ...prev,
                            sort_order: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={lessonForm.is_published}
                        onChange={(e) =>
                          setLessonForm((prev) => ({ ...prev, is_published: e.target.checked }))
                        }
                        className="h-4 w-4 rounded"
                      />
                      Xuất bản
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Lưu bài học
                    </button>
                  </div>
                </form>
              )}

              {/* Danh sách bài học */}
              {topic.lessons.length === 0 ? (
                <p className="px-5 py-4 text-xs text-slate-500">Chưa có bài học nào.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {topic.lessons.map((lesson) => (
                    <li
                      key={lesson.id}
                      className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-400">
                            #{lesson.sort_order}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {lesson.title}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              lesson.is_published
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {lesson.is_published ? 'Đang hiện' : 'Đang ẩn'}
                          </span>
                        </div>
                        {lesson.summary && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                            {lesson.summary}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleLessonPublish(lesson)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          {lesson.is_published ? 'Ẩn' : 'Hiện'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditLesson(lesson)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLesson(lesson)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-700 hover:bg-red-100"
                        >
                          Xóa
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
