import { Link } from 'react-router-dom'
import { PageShell } from '../components/PageShell'

export function LoginPage() {
  return (
    <PageShell>
      <section className="card narrow-card">
        <p className="eyebrow">M2 计划</p>
        <h1>登录</h1>
        <p>登录表单、会话 Cookie + CSRF、按角色跳转将在 M2 实现。</p>
        <p>
          <Link to="/">返回首页</Link>
        </p>
      </section>
    </PageShell>
  )
}
