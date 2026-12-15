import { Navigate, Outlet } from 'react-router-dom'
import type { UserRole } from '../api/types'
import { useAuth } from './auth-context'

interface RequireRoleProps {
  roles: UserRole[]
}

export function RequireRole({ roles }: RequireRoleProps) {
  const { user, status } = useAuth()

  if (status === 'loading') {
    return null
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  if (!roles.includes(user.role)) {
    return <Navigate to="/403" replace />
  }
  return <Outlet />
}
