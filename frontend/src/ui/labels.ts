import type {
  AttemptStatus,
  ExamPhase,
  ExamStatus,
  QuestionType,
  SubmitReason,
  UserRole,
} from '../api/types'

export const ROLE_OPTIONS: UserRole[] = ['STUDENT', 'TEACHER', 'ADMIN']

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: '管理员',
  TEACHER: '教师',
  STUDENT: '学生',
}

export const QUESTION_TYPE_OPTIONS: QuestionType[] = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE']

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE_CHOICE: '单选题',
  MULTIPLE_CHOICE: '多选题',
  TRUE_FALSE: '判断题',
}

export const EXAM_STATUS_OPTIONS: ExamStatus[] = ['DRAFT', 'PUBLISHED', 'WITHDRAWN']

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  DRAFT: '草稿',
  PUBLISHED: '已发布',
  WITHDRAWN: '已撤回',
}

export const EXAM_PHASE_LABELS: Record<ExamPhase, string> = {
  DRAFT: '草稿',
  SCHEDULED: '已发布 · 未开始',
  ONGOING: '进行中',
  ENDED: '已结束',
  WITHDRAWN: '已撤回',
}

export const ATTEMPT_STATUS_LABELS: Record<AttemptStatus, string> = {
  IN_PROGRESS: '进行中',
  SUBMITTED: '已提交',
}

export const SUBMIT_REASON_LABELS: Record<SubmitReason, string> = {
  MANUAL: '手动提交',
  TIMEOUT: '超时交卷',
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}
