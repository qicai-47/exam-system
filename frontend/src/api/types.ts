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
