import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { createAuthValue, makeAuthUser } from '../test/authTestUtils'
import { AuthContext, type AuthContextValue } from './auth-context'
import { RequireAuth } from './RequireAuth'
import { RequireRole } from './RequireRole'

function renderGuards(value: AuthContextValue, initialPath: string) {
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<div>login page</div>} />
          <Route path="/403" element={<div>forbidden page</div>} />
          <Route element={<RequireAuth />}>
            <Route element={<RequireRole roles={['ADMIN']} />}>
              <Route path="/admin/users" element={<div>admin content</div>} />
            </Route>
            <Route element={<RequireRole roles={['TEACHER']} />}>
              <Route path="/teacher/exams" element={<div>teacher content</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('route guards', () => {
  it('redirects anonymous users to the login page', () => {
    renderGuards(createAuthValue(), '/admin/users')

    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('shows a loading state while the session is being checked', () => {
    renderGuards(createAuthValue({ status: 'loading' }), '/admin/users')

    expect(screen.getByRole('status')).toHaveTextContent('加载中…')
  })

  it('allows an admin to open the admin page', () => {
    renderGuards(
      createAuthValue({ user: makeAuthUser(), status: 'authenticated' }),
      '/admin/users',
    )

    expect(screen.getByText('admin content')).toBeInTheDocument()
  })

  it('redirects a teacher who opens an admin page to the forbidden page', () => {
    renderGuards(
      createAuthValue({
        user: makeAuthUser({ id: 2, username: 'teacher', role: 'TEACHER' }),
        status: 'authenticated',
      }),
      '/admin/users',
    )

    expect(screen.getByText('forbidden page')).toBeInTheDocument()
  })
})
