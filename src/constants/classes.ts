export const GRADES = [10, 11, 12] as const
export type Grade = (typeof GRADES)[number]

export const CLASS_SUFFIXES = [
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'A8',
  'A9',
  'A10',
  'A11',
  'A12',
  'A13',
  'A14',
  'A15',
  'B',
  'C',
  'D1',
  'D2',
  'D3',
  'D4',
  'D5',
  'D6',
  'D7',
] as const
export type ClassSuffix = (typeof CLASS_SUFFIXES)[number]

export const FREE_STUDENT_CLASS = 'Học sinh tự do'
export const UNASSIGNED_CLASS_LABEL = 'Chưa chọn lớp'
export type StudentType = 'school' | 'free'

export interface ParsedClassName {
  studentType: StudentType | null
  grade: Grade | null
  suffix: ClassSuffix | null
}

/**
 * Ghép khối và hậu tố thành tên lớp chuẩn (ví dụ: 11A12, 10D7).
 */
export function formatClassName(grade: number, suffix: string): string {
  return `${grade}${suffix.trim().toUpperCase()}`
}

/**
 * Trả về danh sách 24 tên lớp chuẩn của một khối (10, 11 hoặc 12).
 */
export function getClassesByGrade(grade: number): string[] {
  if (!(GRADES as readonly number[]).includes(grade)) {
    return []
  }
  return CLASS_SUFFIXES.map((suffix) => formatClassName(grade, suffix))
}

/**
 * Tách tên lớp đã lưu trong CSDL để nạp sẵn đúng lựa chọn khi chỉnh sửa.
 */
export function parseClassName(className: string | null | undefined): ParsedClassName {
  const trimmed = className?.trim()
  if (!trimmed) {
    return { studentType: null, grade: null, suffix: null }
  }

  if (trimmed.toLowerCase() === FREE_STUDENT_CLASS.toLowerCase()) {
    return { studentType: 'free', grade: null, suffix: null }
  }

  const match = trimmed.toUpperCase().match(/^(10|11|12)\s*([A-Z0-9]+)$/)
  if (!match) {
    return { studentType: null, grade: null, suffix: null }
  }

  const grade = Number(match[1]) as Grade
  const rawSuffix = match[2]
  const matchedSuffix = (CLASS_SUFFIXES as readonly string[]).includes(rawSuffix)
    ? (rawSuffix as ClassSuffix)
    : null

  return {
    studentType: 'school',
    grade,
    suffix: matchedSuffix,
  }
}

/**
 * Nhãn lớp ngắn gọn dùng hiển thị trên thanh điều hướng.
 */
export function getShortClassBadge(className: string | null | undefined): string | null {
  const trimmed = className?.trim()
  if (!trimmed) return null
  if (trimmed.toLowerCase() === FREE_STUDENT_CLASS.toLowerCase()) {
    return 'Tự do'
  }
  return trimmed
}

/**
 * So sánh tên lớp theo thứ tự tự nhiên: Khối 10 -> 11 -> 12,
 * trong mỗi khối xếp 10A1 -> 10A2 -> ... -> 10A10 -> ... -> 10D7,
 * sau đó tới Học sinh tự do và cuối cùng là Chưa chọn lớp.
 */
export function compareClassNames(a: string | null | undefined, b: string | null | undefined): number {
  const labelA = a?.trim() || ''
  const labelB = b?.trim() || ''

  const rank = (value: string): { bucket: number; grade: number; suffixIdx: number; text: string } => {
    if (!value || value.toLowerCase() === UNASSIGNED_CLASS_LABEL.toLowerCase()) {
      return { bucket: 3, grade: 999, suffixIdx: 999, text: value }
    }
    if (value.toLowerCase() === FREE_STUDENT_CLASS.toLowerCase()) {
      return { bucket: 2, grade: 998, suffixIdx: 998, text: value }
    }
    const parsed = parseClassName(value)
    if (parsed.studentType === 'school' && parsed.grade !== null) {
      const idx = parsed.suffix ? CLASS_SUFFIXES.indexOf(parsed.suffix) : -1
      return {
        bucket: 1,
        grade: parsed.grade,
        suffixIdx: idx >= 0 ? idx : 900,
        text: value,
      }
    }
    return { bucket: 1, grade: 990, suffixIdx: 990, text: value }
  }

  const rA = rank(labelA)
  const rB = rank(labelB)

  if (rA.bucket !== rB.bucket) return rA.bucket - rB.bucket
  if (rA.grade !== rB.grade) return rA.grade - rB.grade
  if (rA.suffixIdx !== rB.suffixIdx) return rA.suffixIdx - rB.suffixIdx
  return rA.text.localeCompare(rB.text, 'vi', { numeric: true, sensitivity: 'base' })
}
