import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface PageShellProps {
  children: ReactNode
}

export function PageShell({ children }: PageShellProps) {
  return (
    <div className="page-shell">
      <header className="app-header">
        <Link className="brand" to="/">
          在线考试系统
        </Link>
        <span className="tag">MVP · M1</span>
      </header>
      <main className="page-content">{children}</main>
      <footer className="app-footer">个人项目 · Spring Boot + React + PostgreSQL</footer>
    </div>
  )
}
