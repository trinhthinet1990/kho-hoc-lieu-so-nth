import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react'
import type { QuizData, QuizQuestion } from '../types/quiz'
import { MathText } from './MathText'

const QUESTION_TYPE_LABELS: Record<QuizQuestion['type'], string> = {
  single_choice: 'Nhiều lựa chọn',
  true_false: 'Đúng / Sai',
  short_answer: 'Trả lời ngắn',
}

export function QuizPreviewList({ quizData }: { quizData: QuizData }) {
  return (
    <div className="space-y-4">
      {quizData.sections.map((section, sIdx) => (
        <div
          key={`${section.title}-${sIdx}`}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="border-b border-slate-100 pb-2">
            <h4 className="text-sm font-bold text-slate-900">{section.title}</h4>
            {section.instruction && (
              <p className="mt-0.5 text-xs text-slate-500">{section.instruction}</p>
            )}
          </div>

          <div className="space-y-3">
            {section.questions.map((q, qIdx) => (
              <div
                key={`${q.id}-${qIdx}`}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-700">
                    Câu {qIdx + 1} ({q.id})
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                    {QUESTION_TYPE_LABELS[q.type]}
                  </span>
                </div>

                <p className="font-medium text-slate-900">
                  <MathText text={q.content} />
                </p>

                {q.type === 'single_choice' && (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {(['A', 'B', 'C', 'D'] as const).map((optKey) => {
                      const isCorrect = q.answer === optKey
                      return (
                        <div
                          key={optKey}
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <span className="font-bold">{optKey}.</span>
                          <span className="flex-1">
                            <MathText text={q.options[optKey]} />
                          </span>
                          {isCorrect && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {q.type === 'true_false' && (
                  <div className="space-y-1.5">
                    {q.sub_items.map((sub) => (
                      <div
                        key={sub.key}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <span className="text-slate-800">
                          <strong className="mr-1">{sub.key})</strong>
                          <MathText text={sub.text} />
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                            sub.answer
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {sub.answer ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Đúng
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3 w-3" />
                              Sai
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {q.type === 'short_answer' && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <strong>Đáp án chuẩn:</strong>{' '}
                    {Array.isArray(q.answer) ? q.answer.join(' | ') : q.answer}
                  </div>
                )}

                {q.explanation && (
                  <p className="flex items-start gap-1.5 rounded-lg bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
                    <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span>
                      <strong>Giải thích:</strong> <MathText text={q.explanation} />
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
