import { Link } from 'react-router-dom'
import { Eye, History, Play, X } from 'lucide-react'
import type { QuizAttempt } from '../types/quiz'

interface QuizAttemptsModalProps {
  open: boolean
  onClose: () => void
  quizTitle: string
  resourceId: string
  attempts: QuizAttempt[]
}

function formatDurationReadable(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins === 0) return `${secs} giây`
  if (secs === 0) return `${mins} phút`
  return `${mins}p ${secs}s`
}

export function QuizAttemptsModal({
  open,
  onClose,
  quizTitle,
  resourceId,
  attempts,
}: QuizAttemptsModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-blue-600 uppercase">
              <History className="h-4 w-4" />
              Lịch sử các lần làm bài ({attempts.length} lần)
            </p>
            <h2 className="mt-1 text-base font-bold text-slate-900 sm:text-lg">{quizTitle}</h2>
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

        <div className="mt-4">
          {attempts.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Chưa có lượt làm bài nào cho đề này.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Lần thi</th>
                    <th className="px-4 py-3">Ngày giờ nộp</th>
                    <th className="px-4 py-3 text-right">Điểm số</th>
                    <th className="px-4 py-3 text-right">Số câu đúng</th>
                    <th className="px-4 py-3 text-right">Thời gian làm</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {attempts.map((att, idx) => {
                    const attemptNumber = attempts.length - idx
                    return (
                      <tr key={att.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          Lần {attemptNumber}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 sm:text-sm">
                          {new Date(att.submitted_at).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-blue-700">
                          {Number(att.score).toFixed(2)}/10
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-800">
                          {att.correct_count}/{att.total_questions}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-600 sm:text-sm">
                          {formatDurationReadable(att.time_spent_seconds)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/kiem-tra/${resourceId}?attempt=${att.id}`}
                            onClick={onClose}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 transition hover:bg-blue-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Xem lại bài
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <Link
            to={`/kiem-tra/${resourceId}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Play className="h-4 w-4" />
            Làm lượt mới
          </Link>
        </div>
      </div>
    </div>
  )
}
