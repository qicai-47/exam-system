import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentUser, loginRequest, logoutRequest } from '../api/auth'
import { ApiError } from '../api/client'
import { makeAuthUser } from '../test/authTestUtils'
import { useAuth } from './auth-context'
import { AuthProvider } from './AuthProvider'

vi.mock('../api/auth')
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>()
  return {
    ...actual,
    refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
  }
})

const getCurrentUserMock = vi.mocked(getCurrentUser)
const loginRequestMock = vi.mocked(loginRequest)
const logoutRequestMock = vi.mocked(logoutRequest)

const admin = makeAuthUser()
const teacher = makeAuthUser({ id: 2, username: 'teacher', displayName: '王老师', role: 'TEACHER' })

function Probe() {
  const { user, status, login, logout } = useAuth()
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user">{user?.username ?? 'none'}</span>
      <button
        type="button"
        onClick={() => {
          void login('teacher', 'Secret123!')
        }}
      >
        do-login
      </button>
      <button
        type="button"
        onClick={() => {
          void logout()
        }}
      >
        do-logout
      </button>
    </div>
  )
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset()
    loginRequestMock.mockReset()
    logoutRequestMock.mockReset()
  })

  it('loads the current user from /auth/me', async () => {
    getCurrentUserMock.mockResolvedValue(admin)
    renderProvider()

    expect(screen.getByTestId('status')).toHaveTextContent('loading')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('user')).toHaveTextContent('admin')
  })

  it('logs in and then logs out', async () => {
    const actor = userEvent.setup()
    getCurrentUserMock.mockRejectedValue(new ApiError('请先登录', 401, 'UNAUTHENTICATED'))
    loginRequestMock.mockResolvedValue(teacher)
    logoutRequestMock.mockResolvedValue(undefined)
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))

    await actor.click(screen.getByRole('button', { name: 'do-login' }))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('user')).toHaveTextContent('teacher')
    expect(loginRequestMock).toHaveBeenCalledWith('teacher', 'Secret123!')

    await actor.click(screen.getByRole('button', { name: 'do-logout' }))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('user')).toHaveTextContent('none')
    expect(logoutRequestMock).toHaveBeenCalledTimes(1)
  })

  it('clears the user when the API reports an expired session', async () => {
    getCurrentUserMock.mockResolvedValue(admin)
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))

    act(() => {
      window.dispatchEvent(new Event('exam-system:unauthorized'))
    })

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('user')).toHaveTextContent('none')
  })
})
