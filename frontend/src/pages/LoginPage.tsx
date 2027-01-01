import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { AuthUser } from '../api/types'
import { useAuth } from '../auth/auth-context'
import { canRoleAccessPath, roleHomePath } from '../auth/roleHome'
import { FullPageLoading } from '../components/FullPageLoading'
import { PasswordInput } from '../components/PasswordInput'
import { errorMessage } from '../ui/errors'

function resolveLoginDestination(user: AuthUser, state: unknown): string {
  const from = (state as { from?: { pathname?: string; search?: string } } | null)?.from
  if (from?.pathname && canRoleAccessPath(user.role, from.pathname)) {
    return `${from.pathname}${from.search ?? ''}`
  }
  return roleHomePath(user.role)
}

export function LoginPage() {
  const { user, status, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (status === 'loading') {
    return <FullPageLoading label="正在检查登录状态…" />
  }
  if (status === 'authenticated' && user) {
    return <Navigate to={resolveLoginDestination(user, location.state)} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const authenticated = await login(username, password)
      navigate(resolveLoginDestination(authenticated, location.state), { replace: true })
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <header className="auth-header">
        <Link className="brand" to="/login">
          在线考试系统
        </Link>
        <span className="tag">MVP</span>
      </header>

      <main className="auth-layout">
        <section className="auth-intro">
          <p className="eyebrow">服务端计时 · 自动保存 · 幂等提交</p>
          <h1>在线考试系统</h1>
          <p className="lead">
            一个用于展示全栈交付能力的个人项目：教师组卷发布，学生在服务端倒计时下作答，提交与超时交卷都有确定的结果。
          </p>
          <ul className="feature-list">
            <li>服务端截止时间与自动交卷</li>
            <li>逐题自动保存，刷新即可恢复</li>
            <li>提交幂等，自动判分与教师统计</li>
          </ul>
        </section>

        <section className="card auth-card" aria-labelledby="login-title">
          <p className="eyebrow">欢迎回来</p>
          <h2 id="login-title">登录</h2>
          <p className="hint">使用管理员创建的账号登录。</p>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="login-username">用户名</label>
              <input
                id="login-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="login-password">密码</label>
              <PasswordInput
                id="login-password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            {error && (
              <div className="alert-error" role="alert">
                {error}
              </div>
            )}

            <button className="button button-block" type="submit" disabled={submitting}>
              {submitting ? '登录中…' : '登录'}
            </button>
          </form>

          <p className="hint">学生和教师账号由管理员创建；忘记密码请联系管理员重置。</p>
        </section>
      </main>

      <footer className="app-footer">个人项目 · Spring Boot + React + PostgreSQL</footer>
    </div>
  )
}
