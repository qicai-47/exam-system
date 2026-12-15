import type { AdminUser, PageResponse, UserRole } from './types'
import { apiFetch } from './client'

export interface UserQuery {
  page?: number
  size?: number
  keyword?: string
  role?: UserRole
  enabled?: boolean
}

export interface CreateUserInput {
  username: string
  displayName: string
  password: string
  role: UserRole
}

export interface UpdateUserInput {
  displayName?: string
  role?: UserRole
  enabled?: boolean
}

function toQuery(params: UserQuery): string {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 20))
  if (params.keyword?.trim()) search.set('keyword', params.keyword.trim())
  if (params.role) search.set('role', params.role)
  if (params.enabled !== undefined) search.set('enabled', String(params.enabled))
  return search.toString()
}

export function listUsers(params: UserQuery = {}): Promise<PageResponse<AdminUser>> {
  return apiFetch<PageResponse<AdminUser>>(`/admin/users?${toQuery(params)}`)
}

export function createUser(input: CreateUserInput): Promise<AdminUser> {
  return apiFetch<AdminUser>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateUser(id: number, input: UpdateUserInput): Promise<AdminUser> {
  return apiFetch<AdminUser>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function resetUserPassword(id: number, newPassword: string): Promise<void> {
  return apiFetch<void>(`/admin/users/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  })
}
