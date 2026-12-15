import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useSubjects } from '../../contexts/SubjectsContext'
import { getSubjectIconMeta, SUBJECT_ICON_OPTIONS, SubjectIcon } from '../../lib/icons'
import { supabase } from '../../lib/supabase'
import { slugifyVietnamese } from '../../lib/utils'
import type { Subject } from '../../types/database'

interface SubjectFormState {
  name: string
  slug: string
  description: string
  icon: string
  sort_order: number
  is_published: boolean
}

const INITIAL_FORM: SubjectFormState = {
  name: '',
  slug: '',
  description: '',
  icon: 'book-open',
  sort_order: 1,
  is_published: true,
}

export function AdminSubjectsTab() {
  const { refreshSubjects } = useSubjects()

  const [items, setItems] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [slugTouched, setSlugTouched] = useState(false)
  const [form, setForm] = useState<SubjectFormState>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)

  const loadAllSubjects = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: queryError } = await supabase
      .from('subjects')
      .select('id, slug, name, description, icon, sort_order, is_published')
      .order('sort_order', { ascending: true })

    if (queryError) {
      setError(queryError.message)
      setItems([])
    } else {
      setItems((data as Subject[]) ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadAllSubjects())
  }, [loadAllSubjects])

  function openCreate() {
    setEditingId(null)
    setSlugTouched(false)
    setForm({
      ...INITIAL_FORM,
      sort_order: items.length + 1,
    })
    setFormOpen(true)
  }

  function openEdit(subject: Subject) {
    setEditingId(subject.id)
    setSlugTouched(true)
    setForm({
      name: subject.name,
      slug: subject.slug,
      description: subject.description ?? '',
      icon: subject.icon ?? 'book-open',
      sort_order: subject.sort_order,
      is_published: subject.is_published,
    })
    setFormOpen(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Vui lòng nhập tên môn học.')
      return
    }
    const cleanSlug = slugifyVietnamese(form.slug || form.name)
    if (!cleanSlug) {
      setError('Slug không hợp lệ.')
      return
    }

    setSaving(true)
    setError(null)

    const payload = {
      name: form.name.trim(),
      slug: cleanSlug,
      description: form.description.trim() || null,
      icon: form.icon || 'book-open',
      sort_order: Number.isFinite(form.sort_order) ? form.sort_order : 0,
      is_published: form.is_published,
    }

    const res = editingId
      ? await supabase.from('subjects').update(payload).eq('id', editingId)
      : await supabase.from('subjects').insert(payload)

    if (res.error) {
      setError(res.error.message)
      setSaving(false)
      return
    }

    setSaving(false)
    setFormOpen(false)
    await Promise.all([loadAllSubjects(), refreshSubjects()])
  }

  async function handleTogglePublish(subject: Subject) {
    setError(null)
    const { error: updateError } = await supabase
      .from('subjects')
      .update({ is_published: !subject.is_published })
      .eq('id', subject.id)

    if (updateError) {
      setError(updateError.message)
      return
    }

    await Promise.all([loadAllSubjects(), refreshSubjects()])
  }

  async function handleDelete(subject: Subject) {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa môn "${subject.name}"? Toàn bộ chủ đề, bài học và học liệu thuộc môn này cũng sẽ bị xóa.`,
      )
    ) {
      return
    }
    setError(null)
    const { error: deleteError } = await supabase.from('subjects').delete().eq('id', subject.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    await Promise.all([loadAllSubjects(), refreshSubjects()])
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Quản lý Môn học</h2>
          <p className="text-sm text-slate-600">
            Môn học đang bật hiển thị sẽ tự động xuất hiện trên thanh điều hướng và Trang chủ.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Thêm môn học
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Biểu mẫu thêm / sửa môn học */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? 'Chỉnh sửa môn học' : 'Thêm môn học mới'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên môn học *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  const nextName = e.target.value
                  setForm((prev) => ({
                    ...prev,
                    name: nextName,
                    slug: slugTouched ? prev.slug : slugifyVietnamese(nextName),
                  }))
                }}
                placeholder="Ví dụ: Toán học"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Đường dẫn (slug) *
              </label>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setForm((prev) => ({ ...prev, slug: e.target.value }))
                }}
                placeholder="toan-hoc"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả ngắn</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Giới thiệu ngắn gọn học liệu của môn..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Chọn biểu tượng
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {SUBJECT_ICON_OPTIONS.map((opt) => {
                const selected = form.icon === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, icon: opt.key }))}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                      selected
                        ? 'border-blue-600 bg-white text-blue-700 ring-2 ring-blue-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <SubjectIcon icon={opt.key} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{opt.key}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Thứ tự hiển thị
              </label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sort_order: Number(e.target.value) || 0 }))
                }
                className="w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_published: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Hiển thị công khai (Ẩn/Hiện)
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingId ? 'Lưu thay đổi' : 'Tạo môn học'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {/* Danh sách môn học */}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Đang tải danh sách môn học...
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((subject) => {
            const meta = getSubjectIconMeta(subject.icon)
            return (
              <div
                key={subject.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.bgClass}`}
                  >
                    <SubjectIcon icon={subject.icon} className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{subject.name}</h3>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        /{subject.slug}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        Thứ tự: {subject.sort_order}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          subject.is_published
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {subject.is_published ? 'Đang hiện' : 'Đang ẩn'}
                      </span>
                    </div>
                    {subject.description && (
                      <p className="mt-1 text-xs text-slate-600">{subject.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePublish(subject)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {subject.is_published ? (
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
                    onClick={() => openEdit(subject)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Sửa
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(subject)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
