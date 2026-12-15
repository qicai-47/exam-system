import { Link } from 'react-router-dom'
import { PageShell } from '../components/PageShell'

export function NotFoundPage() {
  return (
    <PageShell>
      <section className="card narrow-card">
        <p className="eyebrow">404</p>
        <h1>页面不存在</h1>
        <p>这个地址没有对应的页面。</p>
        <p>
          <Link to="/">返回首页</Link>
        </p>
      </section>
    </PageShell>
  )
}
