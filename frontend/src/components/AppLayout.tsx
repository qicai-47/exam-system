import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import type { UserRole } from '../api/types'
import { useAuth } from '../auth/auth-context'
import { roleHomePath } from '../auth/roleHome'
import { errorMessage } from '../ui/errors'
import { ROLE_LABELS } from '../ui/labels'

const NAV_ITEMS: Record<UserRole, { to: string; label: string }[]> = {
  ADMIN: [{ to: '/admin/users', label: '用户管理' }],
  TEACHER: [
    { to: '/teacher/questions', label: '题库' },
    { to: '/teacher/exams', label: '考试' },
  ],
  STUDENT: [{ to: '/student/exams', label: '我的考试' }],
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  if (!user) {
    return null
  }

  async function handleLogout() {
    setLoggingOut(true)
    setLogoutError(null)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(errorMessage(error))
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Link className="brand" to={roleHomePath(user.role)}>
            在线考试系统
          </Link>
          <nav className="app-nav" aria-label="主导航">
            {NAV_ITEMS[user.role].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => (isActive ? 'nav-link nav-link-active' : 'nav-link')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="app-user">
            <span className="app-user-name">{user.displayName}</span>
            <span className="role-tag">{ROLE_LABELS[user.role]}</span>
            <button
              type="button"
              className="text-button"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? '退出中…' : '退出登录'}
            </button>
          </div>
        </div>
        {logoutError && (
          <div className="alert-error app-topbar-alert" role="alert">
            {logoutError}
          </div>
        )}
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">个人项目 · Spring Boot + React + PostgreSQL</footer>
    </div>
  )
}
