interface PlaceholderPageProps {
  title: string
  milestone: string
  description: string
}

export function PlaceholderPage({ title, milestone, description }: PlaceholderPageProps) {
  return (
    <section className="card placeholder-card">
      <p className="eyebrow">{milestone} 计划</p>
      <h1>{title}</h1>
      <p className="muted">{description}</p>
    </section>
  )
}
