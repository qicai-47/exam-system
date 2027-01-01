import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { AuthContext, type AuthContextValue } from '../auth/auth-context'
import { createAuthValue, makeAuthUser } from '../test/authTestUtils'
import { LoginPage } from './LoginPage'

function renderLogin(value: AuthContextValue, fromPath?: string) {
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter
        initialEntries={
          fromPath
            ? [{ pathname: '/login', state: { from: { pathname: fromPath, search: '' } } }]
            : ['/login']
        }
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/users" element={<div>admin home</div>} />
          <Route path="/teacher/exams" element={<div>teacher home</div>} />
          <Route path="/student/exams" element={<div>student home</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('LoginPage', () => {
  it('logs in as admin and returns to the protected page', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockResolvedValue(makeAuthUser({ role: 'ADMIN' }))
    renderLogin(createAuthValue({ login }), '/admin/users')

    await user.type(screen.getByLabelText('用户名'), 'admin')
    await user.type(screen.getByLabelText('密码'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(login).toHaveBeenCalledWith('admin', 'Secret123!')
    expect(await screen.findByText('admin home')).toBeInTheDocument()
  })

  it('sends a teacher to the teacher home when the return path is not allowed', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockResolvedValue(
      makeAuthUser({ id: 2, username: 'teacher', displayName: '王老师', role: 'TEACHER' }),
    )
    renderLogin(createAuthValue({ login }), '/admin/users')

    await user.type(screen.getByLabelText('用户名'), 'teacher')
    await user.type(screen.getByLabelText('密码'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByText('teacher home')).toBeInTheDocument()
  })

  it('shows an error when login fails', async () => {
    const user = userEvent.setup()
    const login = vi
      .fn()
      .mockRejectedValue(new ApiError('用户名或密码错误，或账号已停用', 401, 'INVALID_CREDENTIALS'))
    renderLogin(createAuthValue({ login }))

    await user.type(screen.getByLabelText('用户名'), 'admin')
    await user.type(screen.getByLabelText('密码'), 'bad-password')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('用户名或密码错误，或账号已停用')
    expect(screen.getByRole('button', { name: '登录' })).toBeEnabled()
  })

  it('toggles password visibility', async () => {
    const user = userEvent.setup()
    renderLogin(createAuthValue())

    const passwordInput = screen.getByLabelText('密码')
    expect(passwordInput).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: '显示密码' }))
    expect(passwordInput).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: '隐藏密码' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: '隐藏密码' }))
    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  it('redirects an already-authenticated user to their home', async () => {
    const value = createAuthValue({
      user: makeAuthUser({ id: 3, username: 'student', displayName: '小明', role: 'STUDENT' }),
      status: 'authenticated',
    })
    renderLogin(value)

    expect(await screen.findByText('student home')).toBeInTheDocument()
  })
})
