import type { UserRole } from '../api/types'

const ROLE_HOME: Record<UserRole, string> = {
  ADMIN: '/admin/users',
  TEACHER: '/teacher/exams',
  STUDENT: '/student/exams',
}

export function roleHomePath(role: UserRole): string {
  return ROLE_HOME[role]
}

export function canRoleAccessPath(role: UserRole, pathname: string): boolean {
  const prefix = role === 'ADMIN' ? '/admin' : role === 'TEACHER' ? '/teacher' : '/student'
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}
