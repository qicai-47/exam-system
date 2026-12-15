export interface FieldError {
  field: string
  message: string
}

export interface HealthResponse {
  status: string
  db: string
}

interface ProblemDetail {
  title?: string
  detail?: string
  code?: string
  fieldErrors?: FieldError[]
}

interface CsrfResponse {
  token: string
  headerName: string
}

interface CsrfState {
  token: string
  headerName: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: FieldError[]

  constructor(message: string, status: number, code: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

const configuredBase = import.meta.env.VITE_API_BASE
const API_BASE = (configuredBase && configuredBase.trim().length > 0 ? configuredBase : '/api').replace(/\/+$/, '')
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
let csrfState: CsrfState | null = null

async function readResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json') || contentType.includes('problem+json')
  return isJson ? response.json() : undefined
}

function toApiError(response: Response, data: unknown): ApiError {
  const problem = (data ?? {}) as ProblemDetail
  return new ApiError(
    problem.detail ?? `请求失败（${response.status}）`,
    response.status,
    problem.code ?? 'HTTP_ERROR',
    problem.fieldErrors ?? [],
  )
}

function notifyUnauthorized(path: string, status: number): void {
  if (status !== 401 || path === '/auth/login' || typeof window === 'undefined') return
  window.dispatchEvent(new Event('exam-system:unauthorized'))
}

async function fetchCsrfToken(): Promise<CsrfState> {
  const response = await fetch(`${API_BASE}/auth/csrf`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  })
  const data = await readResponseBody(response)
  if (!response.ok) throw toApiError(response, data)
  const payload = (data ?? {}) as Partial<CsrfResponse>
  if (!payload.token || !payload.headerName) throw new Error('无法获取 CSRF token')
  csrfState = { token: payload.token, headerName: payload.headerName }
  return csrfState
}

async function ensureCsrfState(): Promise<CsrfState> {
  return csrfState ?? fetchCsrfToken()
}

/** Call after login/logout because Spring Security rotates the CSRF token on authentication. */
export async function refreshCsrfToken(): Promise<void> {
  await fetchCsrfToken()
}

/** Primarily for tests: clears the in-memory token so the next mutation fetches a fresh one. */
export function clearCsrfTokenCache(): void {
  csrfState = null
}

/**
 * Same-origin JSON fetch wrapper. Session cookies are sent automatically and
 * mutating requests include the CSRF header. One retry handles a token rotated
 * by another tab or by login/logout.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const needsCsrf = !SAFE_METHODS.has(method)
  let attempt = 0

  for (;;) {
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (needsCsrf) {
      const csrf = attempt === 0 ? await ensureCsrfState() : await fetchCsrfToken()
      headers.set(csrf.headerName, csrf.token)
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
    const data = await readResponseBody(response)

    if (!response.ok) {
      const error = toApiError(response, data)
      if (needsCsrf && attempt === 0 && error.status === 403 && error.code === 'CSRF_INVALID') {
        attempt += 1
        continue
      }
      notifyUnauthorized(path, response.status)
      throw error
    }

    return data as T
  }
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health')
}
