import type { PageResponse, Question, QuestionType } from './types'
import { apiFetch } from './client'

export interface QuestionQuery {
  page?: number
  size?: number
  keyword?: string
  type?: QuestionType
}

export interface QuestionOptionInput {
  content: string
  isCorrect: boolean
}

export interface QuestionInput {
  type: QuestionType
  stem: string
  explanation?: string | null
  options: QuestionOptionInput[]
}

function toQuery(params: QuestionQuery): string {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 20))
  if (params.keyword?.trim()) search.set('keyword', params.keyword.trim())
  if (params.type) search.set('type', params.type)
  return search.toString()
}

export function listQuestions(params: QuestionQuery = {}): Promise<PageResponse<Question>> {
  return apiFetch<PageResponse<Question>>(`/questions?${toQuery(params)}`)
}

export function getQuestion(id: number): Promise<Question> {
  return apiFetch<Question>(`/questions/${id}`)
}

export function createQuestion(input: QuestionInput): Promise<Question> {
  return apiFetch<Question>('/questions', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateQuestion(id: number, input: QuestionInput): Promise<Question> {
  return apiFetch<Question>(`/questions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deleteQuestion(id: number): Promise<void> {
  return apiFetch<void>(`/questions/${id}`, { method: 'DELETE' })
}
