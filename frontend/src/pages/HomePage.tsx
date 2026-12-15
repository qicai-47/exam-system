import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchHealth } from '../api/client'
import { PageShell } from '../components/PageShell'

type HealthState = { kind: 'loading' } | { kind: 'ok'; db: string } | { kind: 'error' }

const plannedPages = [
  { to: '/login', title: '登录', note: 'M2：会话登录、CSRF 与角色跳转' },
  { to: '/student/exams', title: '学生 · 我的考试', note: 'M5–M7：作答、自动保存与成绩' },
  { to: '/teacher/exams', title: '教师 · 题库与考试', note: 'M3–M4：组卷、发布与统计' },
  { to: '/admin/users', title: '管理员 · 用户管理', note: 'M2：账号与角色' },
]

export function HomePage() {
  const [health, setHealth] = useState<HealthState>({ kind: 'loading' })

  useEffect(() => {
    let active = true
    fetchHealth()
      .then((response) => {
        if (active) {
          setHealth({ kind: 'ok', db: response.db })
        }
      })
      .catch(() => {
        if (active) {
          setHealth({ kind: 'error' })
        }
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <PageShell>
      <section className="hero">
        <p className="eyebrow">M1 · 工程骨架与测试基线</p>
        <h1>在线考试系统</h1>
        <p className="lead">
          面向演示的个人全栈项目：服务端倒计时、自动保存、幂等提交、超时自动交卷与客观题自动判分。
        </p>
        <div className="hero-actions">
          <Link className="button" to="/login">
            查看登录占位页
          </Link>
          <Link className="button button-secondary" to="/teacher/exams">
            教师端占位页
          </Link>
        </div>
      </section>

      <section className="status-card" aria-live="polite">
        <span className={`status-dot status-dot-${health.kind}`} aria-hidden="true" />
        <div>
          <strong>后端连接</strong>
          {health.kind === 'loading' && <p>正在检查 /api/health…</p>}
          {health.kind === 'ok' && <p>已连接，PostgreSQL 状态：{health.db}</p>}
          {health.kind === 'error' && <p>未连接。请在 backend 目录用 local profile 启动后端。</p>}
        </div>
      </section>

      <section className="module-grid" aria-label="计划页面">
        {plannedPages.map((page) => (
          <Link key={page.to} className="card module-card" to={page.to}>
            <span className="module-kicker">占位页面</span>
            <h2>{page.title}</h2>
            <p>{page.note}</p>
          </Link>
        ))}
      </section>
    </PageShell>
  )
}
