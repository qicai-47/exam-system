import { ApiError } from '../api/client'
import type { FieldError } from '../api/client'

/** Backend detail used for every `fieldErrors` payload; the real cause lives in `fieldErrors`. */
const GENERIC_VALIDATION_MESSAGE = '请求参数校验失败'

function joinFieldMessages(fieldErrors: FieldError[]): string | null {
  const messages = fieldErrors
    .map((fieldError) => fieldError.message.trim())
    .filter((message) => message.length > 0)
  return messages.length > 0 ? messages.join('；') : null
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.message === GENERIC_VALIDATION_MESSAGE) {
      const detailed = joinFieldMessages(error.fieldErrors)
      if (detailed) return detailed
    }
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
