import {
  Atom,
  BookOpen,
  Calculator,
  Code2,
  Dna,
  FlaskConical,
  Globe,
  GraduationCap,
  Landmark,
  Languages,
} from 'lucide-react'

export interface SubjectIconOption {
  key: string
  label: string
  colorClass: string
  bgClass: string
}

export const SUBJECT_ICON_OPTIONS: SubjectIconOption[] = [
  { key: 'atom', label: 'Nguyên tử (Vật lí)', colorClass: 'text-blue-600', bgClass: 'bg-blue-50' },
  { key: 'landmark', label: 'Di tích (Lịch sử)', colorClass: 'text-amber-600', bgClass: 'bg-amber-50' },
  { key: 'languages', label: 'Ngôn ngữ (Tiếng Anh)', colorClass: 'text-emerald-600', bgClass: 'bg-emerald-50' },
  { key: 'code', label: 'Lập trình (Tin học)', colorClass: 'text-violet-600', bgClass: 'bg-violet-50' },
  { key: 'calculator', label: 'Toán học', colorClass: 'text-indigo-600', bgClass: 'bg-indigo-50' },
  { key: 'flask-conical', label: 'Hóa học', colorClass: 'text-cyan-600', bgClass: 'bg-cyan-50' },
  { key: 'book-open', label: 'Ngữ văn / Sách', colorClass: 'text-rose-600', bgClass: 'bg-rose-50' },
  { key: 'dna', label: 'Sinh học', colorClass: 'text-lime-600', bgClass: 'bg-lime-50' },
  { key: 'globe', label: 'Địa lí / Thế giới', colorClass: 'text-teal-600', bgClass: 'bg-teal-50' },
  { key: 'graduation-cap', label: 'Học thuật chung', colorClass: 'text-slate-700', bgClass: 'bg-slate-100' },
]

export function getSubjectIconMeta(icon: string | null): SubjectIconOption {
  return (
    SUBJECT_ICON_OPTIONS.find((item) => item.key === icon) ?? {
      key: 'book-open',
      label: 'Sách',
      colorClass: 'text-blue-600',
      bgClass: 'bg-blue-50',
    }
  )
}

export function SubjectIcon({
  icon,
  className = 'h-5 w-5',
}: {
  icon: string | null
  className?: string
}) {
  const meta = getSubjectIconMeta(icon)
  const combined = `${className} ${meta.colorClass}`

  switch (icon) {
    case 'atom':
      return <Atom className={combined} />
    case 'landmark':
      return <Landmark className={combined} />
    case 'languages':
      return <Languages className={combined} />
    case 'code':
      return <Code2 className={combined} />
    case 'calculator':
      return <Calculator className={combined} />
    case 'flask-conical':
      return <FlaskConical className={combined} />
    case 'dna':
      return <Dna className={combined} />
    case 'globe':
      return <Globe className={combined} />
    case 'graduation-cap':
      return <GraduationCap className={combined} />
    case 'book-open':
    default:
      return <BookOpen className={combined} />
  }
}
