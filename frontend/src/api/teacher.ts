import type { TeacherOverview } from './types'
import { apiFetch } from './client'

export function getTeacherOverview(): Promise<TeacherOverview> {
  return apiFetch<TeacherOverview>('/teacher/overview')
}
