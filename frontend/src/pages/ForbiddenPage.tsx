import { Link } from 'react-router-dom'
import { PageShell } from '../components/PageShell'

export function ForbiddenPage() {
  return (
    <PageShell>
      <section className="card narrow-card">
        <p className="eyebrow">403</p>
        <h1>没有权限访问</h1>
        <p>当前账号不能访问这个页面。</p>
        <p>
          <Link to="/">返回工作台</Link>
        </p>
      </section>
    </PageShell>
  )
}
