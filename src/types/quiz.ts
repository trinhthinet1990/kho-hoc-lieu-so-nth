export type QuizQuestionType = 'single_choice' | 'true_false' | 'short_answer'

export type SingleChoiceAnswer = 'A' | 'B' | 'C' | 'D'
export type TrueFalseKey = 'a' | 'b' | 'c' | 'd'

export interface SingleChoiceQuestion {
  id: string
  type: 'single_choice'
  content: string
  options: {
    A: string
    B: string
    C: string
    D: string
  }
  answer: SingleChoiceAnswer
  explanation?: string
}

export interface TrueFalseSubItem {
  key: TrueFalseKey
  text: string
  answer: boolean
}

export interface TrueFalseQuestion {
  id: string
  type: 'true_false'
  content: string
  sub_items: TrueFalseSubItem[]
  explanation?: string
}

export interface ShortAnswerQuestion {
  id: string
  type: 'short_answer'
  content: string
  answer: string | string[]
  explanation?: string
}

export type QuizQuestion = SingleChoiceQuestion | TrueFalseQuestion | ShortAnswerQuestion

export interface QuizSection {
  title: string
  instruction?: string
  questions: QuizQuestion[]
}

export interface QuizData {
  sections: QuizSection[]
}

export interface QuizValidationResult {
  valid: boolean
  data: QuizData | null
  errors: string[]
  totalQuestions: number
  sectionCount: number
}

const VALID_SINGLE_OPTIONS: SingleChoiceAnswer[] = ['A', 'B', 'C', 'D']
const VALID_TF_KEYS: TrueFalseKey[] = ['a', 'b', 'c', 'd']

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function countQuizQuestions(quizData: QuizData | null | undefined): number {
  if (!quizData || !Array.isArray(quizData.sections)) return 0
  return quizData.sections.reduce(
    (sum, sec) => sum + (Array.isArray(sec.questions) ? sec.questions.length : 0),
    0,
  )
}

export function validateQuizData(rawJson: string): QuizValidationResult {
  const trimmed = rawJson.trim()
  if (!trimmed) {
    return {
      valid: false,
      data: null,
      errors: ['Chưa nhập nội dung JSON cho đề kiểm tra.'],
      totalQuestions: 0,
      sectionCount: 0,
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Cú pháp JSON không hợp lệ.'
    return {
      valid: false,
      data: null,
      errors: [`Lỗi cú pháp JSON: ${detail}`],
      totalQuestions: 0,
      sectionCount: 0,
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      data: null,
      errors: ['Dữ liệu gốc phải là một đối tượng JSON chứa mảng "sections".'],
      totalQuestions: 0,
      sectionCount: 0,
    }
  }

  if (!Array.isArray(parsed.sections) || parsed.sections.length === 0) {
    return {
      valid: false,
      data: null,
      errors: ['Thiếu mảng "sections" hoặc danh sách phần thi đang trống.'],
      totalQuestions: 0,
      sectionCount: 0,
    }
  }

  const errors: string[] = []
  let totalQuestions = 0
  const normalizedSections: QuizSection[] = []

  parsed.sections.forEach((rawSection, sIdx) => {
    const secLabel = `Phần ${sIdx + 1}`
    if (!isPlainObject(rawSection)) {
      errors.push(`${secLabel}: Dữ liệu phần thi phải là một đối tượng JSON.`)
      return
    }

    if (!isNonEmptyString(rawSection.title)) {
      errors.push(`${secLabel}: Thiếu tiêu đề phần ("title").`)
    }

    if (!Array.isArray(rawSection.questions) || rawSection.questions.length === 0) {
      errors.push(`${secLabel}: Thiếu mảng câu hỏi ("questions") hoặc phần này chưa có câu hỏi nào.`)
      return
    }

    const normalizedQuestions: QuizQuestion[] = []

    rawSection.questions.forEach((rawQ, qIdx) => {
      const qLabel = `${secLabel}, Câu ${qIdx + 1}`
      if (!isPlainObject(rawQ)) {
        errors.push(`${qLabel}: Dữ liệu câu hỏi phải là một đối tượng JSON.`)
        return
      }

      if (!isNonEmptyString(rawQ.id)) {
        errors.push(`${qLabel}: Thiếu mã câu hỏi ("id").`)
      }

      if (!isNonEmptyString(rawQ.content)) {
        errors.push(`${qLabel}: Thiếu nội dung câu hỏi ("content").`)
      }

      const explanation =
        typeof rawQ.explanation === 'string' && rawQ.explanation.trim().length > 0
          ? rawQ.explanation.trim()
          : undefined

      if (rawQ.type === 'single_choice') {
        if (!isPlainObject(rawQ.options)) {
          errors.push(`${qLabel}: Thiếu đối tượng lựa chọn "options" (gồm A, B, C, D).`)
          return
        }

        const missingOpts = VALID_SINGLE_OPTIONS.filter(
          (key) => !isNonEmptyString(rawQ.options && (rawQ.options as Record<string, unknown>)[key]),
        )
        if (missingOpts.length > 0) {
          errors.push(`${qLabel}: Thiếu nội dung đáp án ${missingOpts.join(', ')} trong "options".`)
        }

        if (
          typeof rawQ.answer !== 'string' ||
          !VALID_SINGLE_OPTIONS.includes(rawQ.answer as SingleChoiceAnswer)
        ) {
          errors.push(`${qLabel}: Thiếu hoặc sai đáp án đúng ("answer" phải là A, B, C hoặc D).`)
        }

        const opts = rawQ.options as Record<string, unknown>
        normalizedQuestions.push({
          id: isNonEmptyString(rawQ.id) ? rawQ.id.trim() : `q-${sIdx + 1}-${qIdx + 1}`,
          type: 'single_choice',
          content: isNonEmptyString(rawQ.content) ? rawQ.content.trim() : '',
          options: {
            A: typeof opts.A === 'string' ? opts.A.trim() : '',
            B: typeof opts.B === 'string' ? opts.B.trim() : '',
            C: typeof opts.C === 'string' ? opts.C.trim() : '',
            D: typeof opts.D === 'string' ? opts.D.trim() : '',
          },
          answer: (typeof rawQ.answer === 'string' ? rawQ.answer : 'A') as SingleChoiceAnswer,
          ...(explanation ? { explanation } : {}),
        })
        totalQuestions += 1
      } else if (rawQ.type === 'true_false') {
        if (!Array.isArray(rawQ.sub_items) || rawQ.sub_items.length === 0) {
          errors.push(`${qLabel}: Câu Đúng/Sai thiếu mảng "sub_items" (các ý a, b, c, d).`)
          return
        }

        const normalizedSubItems: TrueFalseSubItem[] = []
        rawQ.sub_items.forEach((rawSub, subIdx) => {
          const subLabel = `${qLabel}, Ý ${subIdx + 1}`
          if (!isPlainObject(rawSub)) {
            errors.push(`${subLabel}: Dữ liệu ý Đúng/Sai phải là đối tượng JSON.`)
            return
          }

          if (
            typeof rawSub.key !== 'string' ||
            !VALID_TF_KEYS.includes(rawSub.key as TrueFalseKey)
          ) {
            errors.push(`${subLabel}: Thiếu hoặc sai ký hiệu ý ("key" phải là a, b, c hoặc d).`)
          }

          if (!isNonEmptyString(rawSub.text)) {
            errors.push(`${subLabel}: Thiếu nội dung mệnh đề ("text").`)
          }

          if (typeof rawSub.answer !== 'boolean') {
            errors.push(`${subLabel}: Thiếu đáp án đúng/sai ("answer" phải là true hoặc false).`)
          }

          normalizedSubItems.push({
            key: (typeof rawSub.key === 'string' ? rawSub.key : 'a') as TrueFalseKey,
            text: typeof rawSub.text === 'string' ? rawSub.text.trim() : '',
            answer: Boolean(rawSub.answer),
          })
        })

        normalizedQuestions.push({
          id: isNonEmptyString(rawQ.id) ? rawQ.id.trim() : `q-${sIdx + 1}-${qIdx + 1}`,
          type: 'true_false',
          content: isNonEmptyString(rawQ.content) ? rawQ.content.trim() : '',
          sub_items: normalizedSubItems,
          ...(explanation ? { explanation } : {}),
        })
        totalQuestions += 1
      } else if (rawQ.type === 'short_answer') {
        let validAnswer = false
        let normalizedAnswer: string | string[] = ''

        if (typeof rawQ.answer === 'string') {
          const parts = rawQ.answer
            .split('|')
            .map((p) => p.trim())
            .filter(Boolean)
          if (parts.length > 0) {
            validAnswer = true
            normalizedAnswer = rawQ.answer.trim()
          }
        } else if (Array.isArray(rawQ.answer)) {
          const cleanArr = rawQ.answer
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
          if (cleanArr.length > 0) {
            validAnswer = true
            normalizedAnswer = cleanArr
          }
        }

        if (!validAnswer) {
          errors.push(
            `${qLabel}: Câu trả lời ngắn thiếu đáp án chuẩn ("answer" là chuỗi hoặc mảng đáp án).`,
          )
        }

        normalizedQuestions.push({
          id: isNonEmptyString(rawQ.id) ? rawQ.id.trim() : `q-${sIdx + 1}-${qIdx + 1}`,
          type: 'short_answer',
          content: isNonEmptyString(rawQ.content) ? rawQ.content.trim() : '',
          answer: normalizedAnswer,
          ...(explanation ? { explanation } : {}),
        })
        totalQuestions += 1
      } else {
        errors.push(
          `${qLabel}: Loại câu hỏi ("type") không hợp lệ. Chỉ chấp nhận: single_choice, true_false, short_answer.`,
        )
      }
    })

    normalizedSections.push({
      title: isNonEmptyString(rawSection.title) ? rawSection.title.trim() : '',
      ...(typeof rawSection.instruction === 'string' && rawSection.instruction.trim().length > 0
        ? { instruction: rawSection.instruction.trim() }
        : {}),
      questions: normalizedQuestions,
    })
  })

  if (errors.length > 0) {
    return {
      valid: false,
      data: null,
      errors,
      totalQuestions,
      sectionCount: parsed.sections.length,
    }
  }

  return {
    valid: true,
    data: { sections: normalizedSections },
    errors: [],
    totalQuestions,
    sectionCount: normalizedSections.length,
  }
}

export const SAMPLE_QUIZ_DATA: QuizData = {
  sections: [
    {
      title: 'Phần I. Trắc nghiệm nhiều lựa chọn',
      instruction: 'Chọn một phương án đúng nhất cho mỗi câu hỏi.',
      questions: [
        {
          id: 'q1',
          type: 'single_choice',
          content: 'Đơn vị của chu kì dao động trong hệ SI là gì?',
          options: {
            A: 'Hertz (Hz)',
            B: 'Giây (s)',
            C: 'Mét (m)',
            D: 'Radian (rad)',
          },
          answer: 'B',
          explanation: 'Chu kì là khoảng thời gian vật thực hiện một dao động toàn phần, đơn vị là giây (s).',
        },
        {
          id: 'q2',
          type: 'single_choice',
          content: 'Trong chuyển động dao động điều hòa, đại lượng nào luôn đổi chiều theo thời gian?',
          options: {
            A: 'Biên độ dao động',
            B: 'Tần số góc',
            C: 'Li độ',
            D: 'Chu kì',
          },
          answer: 'C',
          explanation: 'Li độ x biến thiên điều hòa theo hàm cos/sin nên luôn đổi dấu theo thời gian.',
        },
      ],
    },
    {
      title: 'Phần II. Câu trắc nghiệm đúng sai',
      instruction: 'Trong mỗi ý a, b, c, d, xác định mệnh đề đúng hoặc sai.',
      questions: [
        {
          id: 'q3',
          type: 'true_false',
          content: 'Xét một vật dao động điều hòa với phương trình x = 4cos(2πt) (cm):',
          sub_items: [
            { key: 'a', text: 'Biên độ dao động của vật là 4 cm.', answer: true },
            { key: 'b', text: 'Tần số góc của dao động là 2 rad/s.', answer: false },
            { key: 'c', text: 'Chu kì dao động của vật là 1 giây.', answer: true },
            { key: 'd', text: 'Tại thời điểm t = 0, vật đang ở vị trí cân bằng.', answer: false },
          ],
          explanation: 'Từ phương trình: A = 4 cm, ω = 2π rad/s => T = 2π/ω = 1 s; tại t = 0 thì x = 4 cm (biên dương).',
        },
      ],
    },
    {
      title: 'Phần III. Trắc nghiệm trả lời ngắn',
      instruction: 'Điền giá trị hoặc đáp án ngắn gọn chính xác.',
      questions: [
        {
          id: 'q4',
          type: 'short_answer',
          content: 'Một vật thực hiện được 20 dao động toàn phần trong 10 giây. Tần số dao động của vật bằng bao nhiêu Hz?',
          answer: '2|2 Hz|2Hz',
          explanation: 'Tần số f = N / Δt = 20 / 10 = 2 Hz.',
        },
      ],
    },
  ],
}

export const SAMPLE_QUIZ_JSON = JSON.stringify(SAMPLE_QUIZ_DATA, null, 2)

export type QuizUserAnswerValue = string | Partial<Record<TrueFalseKey, boolean>>
export type QuizUserAnswers = Record<string, QuizUserAnswerValue>

export interface QuizAttempt {
  id: string
  resource_id: string
  user_id: string
  score: number
  correct_count: number
  total_questions: number
  time_spent_seconds: number
  user_answers: QuizUserAnswers
  submitted_at: string
}

export interface QuestionGradeResult {
  questionId: string
  ratio: number
  earnedScore: number
  maxScore: number
  isFullyCorrect: boolean
}

export interface QuizGradeSummary {
  score: number
  correctCount: number
  totalQuestions: number
  resultsById: Record<string, QuestionGradeResult>
}

export function normalizeShortAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ')
}

export function isQuestionAnswered(
  question: QuizQuestion,
  userAnswers: QuizUserAnswers,
): boolean {
  const val = userAnswers[question.id]
  if (question.type === 'single_choice') {
    return typeof val === 'string' && val.length > 0
  }
  if (question.type === 'short_answer') {
    return typeof val === 'string' && val.trim().length > 0
  }
  if (typeof val !== 'object' || val === null) return false
  return question.sub_items.every((sub) => typeof val[sub.key] === 'boolean')
}

export function gradeQuizSubmission(
  quizData: QuizData,
  userAnswers: QuizUserAnswers,
): QuizGradeSummary {
  const allQuestions = quizData.sections.flatMap((s) => s.questions)
  const totalQuestions = allQuestions.length

  if (totalQuestions === 0) {
    return { score: 0, correctCount: 0, totalQuestions: 0, resultsById: {} }
  }

  const maxPerQuestion = 10 / totalQuestions
  let rawTotal = 0
  let correctCount = 0
  const resultsById: Record<string, QuestionGradeResult> = {}

  for (const q of allQuestions) {
    const val = userAnswers[q.id]
    let ratio = 0

    if (q.type === 'single_choice') {
      if (typeof val === 'string' && val === q.answer) {
        ratio = 1
      }
    } else if (q.type === 'true_false') {
      const subMap = typeof val === 'object' && val !== null ? val : {}
      const totalSubs = q.sub_items.length
      let rightSubs = 0
      for (const sub of q.sub_items) {
        if (typeof subMap[sub.key] === 'boolean' && subMap[sub.key] === sub.answer) {
          rightSubs += 1
        }
      }

      if (totalSubs === 4) {
        if (rightSubs === 1) ratio = 0.1
        else if (rightSubs === 2) ratio = 0.25
        else if (rightSubs === 3) ratio = 0.5
        else if (rightSubs === 4) ratio = 1
      } else if (totalSubs > 0) {
        ratio = rightSubs / totalSubs
      }
    } else if (q.type === 'short_answer') {
      if (typeof val === 'string' && val.trim().length > 0) {
        const normalizedUser = normalizeShortAnswer(val)
        const expectedList = Array.isArray(q.answer) ? q.answer : q.answer.split('|')
        const matched = expectedList.some(
          (candidate) => normalizeShortAnswer(candidate) === normalizedUser,
        )
        if (matched) {
          ratio = 1
        }
      }
    }

    const isFullyCorrect = ratio === 1
    if (isFullyCorrect) {
      correctCount += 1
    }

    const earnedScore = Math.round(maxPerQuestion * ratio * 100) / 100
    rawTotal += maxPerQuestion * ratio

    resultsById[q.id] = {
      questionId: q.id,
      ratio,
      earnedScore,
      maxScore: Math.round(maxPerQuestion * 100) / 100,
      isFullyCorrect,
    }
  }

  const score = Math.round(rawTotal * 100) / 100

  return {
    score,
    correctCount,
    totalQuestions,
    resultsById,
  }
}
