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

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED'

export type SubmitReason = 'MANUAL' | 'TIMEOUT'

export interface StudentAttemptSummary {
  id: number
  status: AttemptStatus
  deadlineAt: string
  submittedAt: string | null
  score: number | null
  maxScore: number | null
  submitReason: SubmitReason | null
}

export interface StudentExam {
  id: number
  title: string
  description: string | null
  durationMinutes: number
  startAt: string
  endAt: string
  passScore: number | null
  phase: ExamPhase
  questionCount: number
  totalScore: number
  myAttempt: StudentAttemptSummary | null
}

export interface AttemptStartResponse {
  attemptId: number
  examId: number
  examTitle: string
  status: AttemptStatus
  startedAt: string
  deadlineAt: string
  serverTime: string
}

export interface AttemptOption {
  id: number
  optionKey: string
  content: string
  order: number
}

export interface AttemptQuestion {
  examQuestionId: number
  order: number
  type: QuestionType
  stem: string
  score: number
  options: AttemptOption[]
}

export interface AttemptAnswer {
  examQuestionId: number
  selectedOptionIds: number[]
}

export interface AttemptState {
  attemptId: number
  examId: number
  examTitle: string
  status: AttemptStatus
  startedAt: string
  deadlineAt: string
  serverTime: string
  questions: AttemptQuestion[]
  answers: AttemptAnswer[]
}

export interface SaveAnswerResponse {
  examQuestionId: number
  selectedOptionIds: number[]
  savedAt: string
  serverTime: string
}

export interface SubmitAttemptResponse {
  attemptId: number
  status: AttemptStatus
  score: number
  maxScore: number
  submittedAt: string
  submitReason: SubmitReason
}
