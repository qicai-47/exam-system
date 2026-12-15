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

/**
 * Same-origin JSON fetch wrapper. Session cookies are sent automatically.
 * CSRF handling is added in M2 together with the login endpoints.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  })

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json') || contentType.includes('problem+json')
  const data: unknown = isJson ? await response.json() : undefined

  if (!response.ok) {
    const problem = (data ?? {}) as ProblemDetail
    throw new ApiError(
      problem.detail ?? `请求失败（${response.status}）`,
      response.status,
      problem.code ?? 'HTTP_ERROR',
      problem.fieldErrors ?? [],
    )
  }

  return data as T
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health')
}
