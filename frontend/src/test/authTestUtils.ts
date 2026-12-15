import type { AdminUser, AuthUser } from '../api/types'
import type { AuthContextValue } from '../auth/auth-context'

export function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    status: 'anonymous',
    login: async () => {
      throw new Error('login not stubbed')
    },
    logout: async () => {},
    ...overrides,
  }
}

export function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    username: 'admin',
    displayName: '管理员',
    role: 'ADMIN',
    ...overrides,
  }
}

export function makeAdminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 2,
    username: 'teacher1',
    displayName: '王老师',
    role: 'TEACHER',
    enabled: true,
    createdAt: '2026-12-15T10:00:00Z',
    updatedAt: '2026-12-15T10:00:00Z',
    ...overrides,
  }
}
