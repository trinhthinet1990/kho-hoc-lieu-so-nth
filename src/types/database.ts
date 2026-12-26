import type { Grade, StudentType } from '../constants/classes'
import type { QuizData } from './quiz'

export type UserRole = 'student' | 'reviewer' | 'admin'
export type UserStatus = 'pending' | 'active' | 'locked'

export type ResourceType =
  | 'sketchnote'
  | 'document'
  | 'video'
  | 'game'
  | 'simulation'
  | 'interactive_app'
  | 'quiz'
  | 'other'

export type SubmissionGroup = 'static' | 'link' | 'executable'

export type AssessmentType =
  | 'practice'
  | 'quiz_15m'
  | 'regular'
  | 'midterm'
  | 'final'

export type OriginType =
  | 'student_self'
  | 'teacher_authored'
  | 'student_guided'
  | 'co_created'
  | 'external_reference'

export interface Subject {
  id: string
  slug: string
  name: string
  description: string | null
  icon: string | null
  sort_order: number
  is_published: boolean
  created_at?: string
  updated_at?: string
}

export interface Topic {
  id: string
  subject_id: string
  grade: 10 | 11 | 12
  slug: string
  title: string
  description: string | null
  sort_order: number
  is_published: boolean
  created_at?: string
  updated_at?: string
}

export interface Lesson {
  id: string
  topic_id: string
  slug: string
  title: string
  summary: string | null
  sort_order: number
  is_published: boolean
  created_at?: string
  updated_at?: string
}

export interface Profile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  school_name: string | null
  grade: Grade | null
  class_name: string | null
  student_type: StudentType | null
  role: UserRole
  status: UserStatus
}

export interface Resource {
  id: string
  subject_id: string
  lesson_id: string | null
  grade: 10 | 11 | 12
  title: string
  description: string | null
  resource_type: ResourceType
  submission_group: SubmissionGroup
  assessment_type: AssessmentType | null
  duration_minutes: number | null
  semester: 1 | 2 | null
  url: string | null
  quiz_data: QuizData | null
  thumbnail_url: string | null
  origin_type: OriginType
  author_name: string | null
  author_class: string | null
  mentor_name: string | null
  source_reference: string | null
  is_ai_assisted: boolean
  ai_tools: string | null
  submitted_by: string | null
  reviewed_by: string | null
  created_by: string | null
  sort_order: number
  is_published: boolean
  created_at?: string
  updated_at?: string
}

export const GRADE_OPTIONS: Array<10 | 11 | 12> = [10, 11, 12]

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  sketchnote: 'Sketchnote / Sơ đồ tư duy',
  document: 'Tài liệu / Phiếu học tập',
  video: 'Video bài giảng',
  game: 'Trò chơi học tập',
  simulation: 'Mô phỏng tương tác',
  interactive_app: 'Ứng dụng luyện tập',
  quiz: 'Bài tập & Kiểm tra',
  other: 'Học liệu số khác',
}

export const SUBMISSION_GROUP_LABELS: Record<SubmissionGroup, string> = {
  static: 'Nhóm tĩnh (Ảnh WebP, PDF)',
  link: 'Nhóm liên kết (YouTube, Drive, Canva, Forms...)',
  executable: 'Nhóm mã thực thi (HTML5 / Mô phỏng iframe)',
}

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  practice: 'Luyện tập',
  quiz_15m: 'Kiểm tra 15 phút',
  regular: 'Kiểm tra thường xuyên',
  midterm: 'Giữa kì',
  final: 'Định kì / Cuối kì',
}

export const ORIGIN_TYPE_LABELS: Record<OriginType, string> = {
  student_self: 'Học sinh tự thực hiện',
  teacher_authored: 'Giáo viên tự biên soạn',
  student_guided: 'Học sinh thực hiện dưới sự hướng dẫn của giáo viên',
  co_created: 'Giáo viên và học sinh cùng thực hiện',
  external_reference: 'Học liệu tham khảo từ nguồn khác',
}

export type ProgressStatus = 'accessed' | 'completed'

export interface ProgressRecord {
  id: string
  user_id: string
  resource_id: string
  status: ProgressStatus
  first_accessed_at: string
  last_accessed_at: string
  completed_at: string | null
  updated_at: string
}

export interface ReviewerSubject {
  reviewer_id: string
  subject_id: string
  assigned_by: string | null
  assigned_at: string
}

export type SubmissionStatus =
  | 'pending_review'
  | 'content_approved'
  | 'needs_revision'
  | 'rejected'
  | 'published'

export interface ResourceSubmission {
  id: string
  submitted_by: string
  subject_id: string
  lesson_id: string | null
  grade: 10 | 11 | 12
  title: string
  description: string
  resource_type: ResourceType
  submission_group: SubmissionGroup
  assessment_type: AssessmentType | null
  duration_minutes: number | null
  semester: 1 | 2 | null
  external_url: string | null
  quiz_data: QuizData | null
  storage_path: string | null
  file_name: string | null
  file_mime_type: string | null
  origin_type: OriginType
  author_name: string
  author_class: string | null
  allow_show_class: boolean
  mentor_name: string | null
  source_reference: string | null
  is_ai_assisted: boolean
  ai_tools: string | null
  ai_process_note: string | null
  pledge_confirmed: boolean
  status: SubmissionStatus
  reviewed_by: string | null
  reviewed_at: string | null
  reviewer_note: string | null
  technical_checked: boolean
  published_by: string | null
  published_at: string | null
  admin_note: string | null
  published_resource_id: string | null
  created_at: string
  updated_at: string
}

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending_review: 'Chờ duyệt chuyên môn',
  content_approved: 'Đạt chuyên môn – Chờ xuất bản',
  needs_revision: 'Cần chỉnh sửa',
  rejected: 'Không đạt',
  published: 'Đã công khai',
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  student: 'Học sinh',
  reviewer: 'GV bộ môn (Reviewer)',
  admin: 'Quản trị viên',
}

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  pending: 'Chờ duyệt',
  active: 'Đang hoạt động',
  locked: 'Tạm khóa',
}

export function getDefaultSubmissionGroup(type: ResourceType): SubmissionGroup {
  if (type === 'sketchnote' || type === 'document') return 'static'
  if (type === 'game' || type === 'simulation' || type === 'interactive_app') return 'executable'
  return 'link'
}
