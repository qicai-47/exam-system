import type {
  AttemptAnswer,
  AttemptResult,
  AttemptStartResponse,
  AttemptState,
  PageResponse,
  SaveAnswerResponse,
  StudentExam,
  SubmitAttemptResponse,
} from './types'
import { apiFetch } from './client'

export interface StudentExamQuery {
  page?: number
  size?: number
}

function toQuery(params: StudentExamQuery): string {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 20))
  return search.toString()
}

export function listStudentExams(params: StudentExamQuery = {}): Promise<PageResponse<StudentExam>> {
  return apiFetch<PageResponse<StudentExam>>(`/student/exams?${toQuery(params)}`)
}

export function startAttempt(examId: number): Promise<AttemptStartResponse> {
  return apiFetch<AttemptStartResponse>(`/exams/${examId}/attempts`, { method: 'POST' })
}

export function getAttempt(attemptId: number): Promise<AttemptState> {
  return apiFetch<AttemptState>(`/attempts/${attemptId}`)
}

export function saveAttemptAnswer(
  attemptId: number,
  examQuestionId: number,
  selectedOptionIds: number[],
): Promise<SaveAnswerResponse> {
  return apiFetch<SaveAnswerResponse>(`/attempts/${attemptId}/answers/${examQuestionId}`, {
    method: 'PUT',
    body: JSON.stringify({ selectedOptionIds }),
  })
}

export function submitAttempt(
  attemptId: number,
  answers: AttemptAnswer[],
): Promise<SubmitAttemptResponse> {
  return apiFetch<SubmitAttemptResponse>(`/attempts/${attemptId}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  })
}

export function getAttemptResult(attemptId: number): Promise<AttemptResult> {
  return apiFetch<AttemptResult>(`/attempts/${attemptId}/result`)
}
