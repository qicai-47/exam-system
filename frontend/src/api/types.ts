export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN'

export interface AuthUser {
  id: number
  username: string
  displayName: string
  role: UserRole
}

export interface AdminUser extends AuthUser {
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface PageResponse<T> {
  items: T[]
  page: number
  size: number
  total: number
}

export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE'

export interface QuestionOption {
  id: number
  optionKey: string
  content: string
  isCorrect: boolean
  order: number
}

export interface Question {
  id: number
  type: QuestionType
  stem: string
  explanation: string | null
  options: QuestionOption[]
  createdAt: string
  updatedAt: string
}

export type ExamStatus = 'DRAFT' | 'PUBLISHED'

export type ExamPhase = 'DRAFT' | 'SCHEDULED' | 'ONGOING' | 'ENDED'

export interface ExamQuestionOption {
  id: number
  optionKey: string
  content: string
  isCorrect: boolean
  order: number
}

export interface ExamQuestion {
  id: number
  sourceQuestionId: number | null
  type: QuestionType
  stem: string
  explanation: string | null
  score: number
  order: number
  options: ExamQuestionOption[]
}

export interface ExamSummary {
  id: number
  title: string
  description: string | null
  durationMinutes: number
  startAt: string
  endAt: string
  passScore: number | null
  status: ExamStatus
  phase: ExamPhase
  publishedAt: string | null
  questionCount: number
  totalScore: number
  createdAt: string
  updatedAt: string
}

export interface ExamDetail extends ExamSummary {
  questions: ExamQuestion[]
}

export interface ExamInput {
  title: string
  description: string | null
  durationMinutes: number
  startAt: string
  endAt: string
  passScore: number | null
}
