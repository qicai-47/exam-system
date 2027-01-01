import type {
  ExamDetail,
  ExamInput,
  ExamQuestion,
  ExamStats,
  ExamStatus,
  ExamSummary,
  PageResponse,
  TeacherAttempt,
} from './types'
import { apiFetch } from './client'

export interface ExamQuery {
  page?: number
  size?: number
  keyword?: string
  status?: ExamStatus
}

export interface AddExamQuestionInput {
  questionId: number
  score: number
}

export interface ExamAttemptQuery {
  page?: number
  size?: number
}

function toQuery(params: ExamQuery): string {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 20))
  if (params.keyword?.trim()) search.set('keyword', params.keyword.trim())
  if (params.status) search.set('status', params.status)
  return search.toString()
}

export function listExams(params: ExamQuery = {}): Promise<PageResponse<ExamSummary>> {
  return apiFetch<PageResponse<ExamSummary>>(`/exams?${toQuery(params)}`)
}

export function getExam(id: number): Promise<ExamDetail> {
  return apiFetch<ExamDetail>(`/exams/${id}`)
}

export function createExam(input: ExamInput): Promise<ExamDetail> {
  return apiFetch<ExamDetail>('/exams', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateExam(id: number, input: ExamInput): Promise<ExamDetail> {
  return apiFetch<ExamDetail>(`/exams/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deleteExam(id: number): Promise<void> {
  return apiFetch<void>(`/exams/${id}`, { method: 'DELETE' })
}

export function addExamQuestion(examId: number, input: AddExamQuestionInput): Promise<ExamQuestion> {
  return apiFetch<ExamQuestion>(`/exams/${examId}/questions`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateExamQuestionScore(
  examId: number,
  examQuestionId: number,
  score: number,
): Promise<ExamQuestion> {
  return apiFetch<ExamQuestion>(`/exams/${examId}/questions/${examQuestionId}`, {
    method: 'PUT',
    body: JSON.stringify({ score }),
  })
}

export function reorderExamQuestions(examId: number, examQuestionIds: number[]): Promise<void> {
  return apiFetch<void>(`/exams/${examId}/questions/order`, {
    method: 'PUT',
    body: JSON.stringify({ examQuestionIds }),
  })
}

export function removeExamQuestion(examId: number, examQuestionId: number): Promise<void> {
  return apiFetch<void>(`/exams/${examId}/questions/${examQuestionId}`, {
    method: 'DELETE',
  })
}

export function publishExam(examId: number): Promise<ExamDetail> {
  return apiFetch<ExamDetail>(`/exams/${examId}/publish`, { method: 'POST' })
}

export function withdrawExam(examId: number): Promise<ExamDetail> {
  return apiFetch<ExamDetail>(`/exams/${examId}/withdraw`, { method: 'POST' })
}

export function listExamAttempts(
  examId: number,
  params: ExamAttemptQuery = {},
): Promise<PageResponse<TeacherAttempt>> {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 20))
  return apiFetch<PageResponse<TeacherAttempt>>(`/exams/${examId}/attempts?${search.toString()}`)
}

export function getExamStats(examId: number): Promise<ExamStats> {
  return apiFetch<ExamStats>(`/exams/${examId}/stats`)
}
