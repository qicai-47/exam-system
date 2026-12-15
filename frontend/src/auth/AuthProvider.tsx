import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { getCurrentUser, loginRequest, logoutRequest } from '../api/auth'
import { ApiError, refreshCsrfToken } from '../api/client'
import type { AuthUser } from '../api/types'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')

  useEffect(() => {
    let active = true
    const handleUnauthorized = () => {
      setUser(null)
      setStatus('anonymous')
    }
    window.addEventListener('exam-system:unauthorized', handleUnauthorized)

    getCurrentUser()
      .then((current) => {
        if (!active) return
        setUser(current)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setStatus('anonymous')
      })

    return () => {
      active = false
      window.removeEventListener('exam-system:unauthorized', handleUnauthorized)
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const authenticated = await loginRequest(username, password)
    await refreshCsrfToken().catch(() => undefined)
    setUser(authenticated)
    setStatus('authenticated')
    return authenticated
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error
      }
    }
    await refreshCsrfToken().catch(() => undefined)
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, logout }),
    [user, status, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
