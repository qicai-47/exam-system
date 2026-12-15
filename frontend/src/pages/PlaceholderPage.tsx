import { Link } from 'react-router-dom'
import { PageShell } from '../components/PageShell'

interface PlaceholderPageProps {
  title: string
  milestone: string
  description: string
}

export function PlaceholderPage({ title, milestone, description }: PlaceholderPageProps) {
  return (
    <PageShell>
      <section className="card narrow-card">
        <p className="eyebrow">{milestone} 计划</p>
        <h1>{title}</h1>
        <p>{description}</p>
        <p>
          <Link to="/">返回首页</Link>
        </p>
      </section>
    </PageShell>
  )
}
