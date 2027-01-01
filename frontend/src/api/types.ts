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

export type ExamStatus = 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN'

export type ExamPhase = 'DRAFT' | 'SCHEDULED' | 'ONGOING' | 'ENDED' | 'WITHDRAWN'

export interface TeacherOverview {
  studentCount: number
}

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

export interface AttemptReviewOption {
  id: number
  optionKey: string
  content: string
  isCorrect: boolean
  order: number
}

export interface AttemptReviewQuestion {
  examQuestionId: number
  order: number
  type: QuestionType
  stem: string
  score: number
  earnedScore: number
  selectedOptionIds: number[]
  correctOptionIds: number[]
  explanation: string | null
  options: AttemptReviewOption[]
}

export interface AttemptResult {
  attemptId: number
  examId: number
  examTitle: string
  score: number
  maxScore: number
  passScore: number | null
  passed: boolean | null
  submittedAt: string
  submitReason: SubmitReason
  examEndAt: string
  reviewAvailable: boolean
  review: AttemptReviewQuestion[] | null
}

export interface TeacherAttempt {
  attemptId: number
  studentId: number
  username: string
  displayName: string
  status: AttemptStatus
  startedAt: string
  deadlineAt: string
  submittedAt: string | null
  submitReason: SubmitReason | null
  score: number | null
  maxScore: number | null
}

export interface ScoreDistributionBucket {
  label: string
  count: number
}

export interface ExamQuestionStats {
  examQuestionId: number
  order: number
  stem: string
  score: number
  answeredCount: number
  correctCount: number
  accuracy: number | null
}

export interface ExamStats {
  examId: number
  passScore: number | null
  attemptCount: number
  submittedCount: number
  inProgressCount: number
  averageScore: number | null
  highestScore: number | null
  lowestScore: number | null
  passRate: number | null
  distribution: ScoreDistributionBucket[]
  questions: ExamQuestionStats[]
}
