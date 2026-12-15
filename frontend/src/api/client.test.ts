import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch, clearCsrfTokenCache, fetchHealth } from './client'

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  })
}

function requestInit(call: unknown[] | undefined): RequestInit {
  return (call?.[1] ?? {}) as RequestInit
}

describe('apiFetch', () => {
  beforeEach(() => {
    clearCsrfTokenCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('calls the API base path and parses a health response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'UP', db: 'UP' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchHealth()).resolves.toEqual({ status: 'UP', db: 'UP' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.objectContaining({ credentials: 'include' }))
  })

  it('turns a ProblemDetail response into an ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            title: 'Conflict',
            status: 409,
            detail: '考试已结束',
            code: 'EXAM_ENDED',
          },
          409,
          'application/problem+json',
        ),
      ),
    )

    let caught: unknown
    try {
      await apiFetch('/health')
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ApiError)
    expect(caught).toMatchObject({ status: 409, code: 'EXAM_ENDED', message: '考试已结束' })
  })

  it('fetches a CSRF token and sends it on mutating requests', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ token: 'csrf-1', headerName: 'X-XSRF-TOKEN' }))
      .mockResolvedValueOnce(jsonResponse({ id: 1 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      apiFetch<{ id: number }>('/admin/users', { method: 'POST', body: JSON.stringify({ username: 'a' }) }),
    ).resolves.toEqual({ id: 1 })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/csrf')
    const mutationCall = fetchMock.mock.calls[1]
    expect(mutationCall?.[0]).toBe('/api/admin/users')
    const init = requestInit(mutationCall)
    const headers = new Headers(init.headers)
    expect(headers.get('X-XSRF-TOKEN')).toBe('csrf-1')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(init.credentials).toBe('include')
  })

  it('retries once with a fresh CSRF token after a CSRF_INVALID response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ token: 'csrf-old', headerName: 'X-XSRF-TOKEN' }))
      .mockResolvedValueOnce(
        jsonResponse(
          { code: 'CSRF_INVALID', detail: 'CSRF 校验失败，请刷新页面后重试' },
          403,
          'application/problem+json',
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ token: 'csrf-new', headerName: 'X-XSRF-TOKEN' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiFetch('/admin/users', { method: 'POST', body: '{}' })).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledTimes(4)
    const retriedHeaders = new Headers(requestInit(fetchMock.mock.calls[3]).headers)
    expect(retriedHeaders.get('X-XSRF-TOKEN')).toBe('csrf-new')
  })

  it('dispatches an unauthorized event when an authenticated API returns 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { code: 'UNAUTHENTICATED', detail: '请先登录' },
          401,
          'application/problem+json',
        ),
      ),
    )
    const listener = vi.fn()
    window.addEventListener('exam-system:unauthorized', listener)

    try {
      await expect(apiFetch('/auth/me')).rejects.toBeInstanceOf(ApiError)
    } finally {
      window.removeEventListener('exam-system:unauthorized', listener)
    }

    expect(listener).toHaveBeenCalledTimes(1)
  })
})
