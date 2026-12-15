import { ApiError } from '../api/client'
import type { FieldError } from '../api/client'

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message
  }
  return '请求失败，请稍后重试'
}

export function errorDetails(error: unknown): { message: string; fieldErrors: FieldError[] } {
  if (error instanceof ApiError) {
    return { message: error.message, fieldErrors: error.fieldErrors }
  }
  return { message: errorMessage(error), fieldErrors: [] }
}
