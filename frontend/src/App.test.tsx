import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from './AppRoutes'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('AppRoutes', () => {
  it('renders the login placeholder', () => {
    renderAt('/login')

    expect(screen.getByRole('heading', { name: '登录' })).toBeInTheDocument()
  })

  it('renders the not-found page for unknown paths', () => {
    renderAt('/missing')

    expect(screen.getByRole('heading', { name: '页面不存在' })).toBeInTheDocument()
  })
})
