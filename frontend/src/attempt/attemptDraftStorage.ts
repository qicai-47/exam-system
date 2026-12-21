import type { AttemptState } from '../api/types'
import type { PendingAnswer } from './useAutoSave'

const DRAFT_PREFIX = 'exam-system:attempt-draft:'

export function draftStorageKey(attemptId: number): string {
  return `${DRAFT_PREFIX}${attemptId}`
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function clearPendingAnswers(attemptId: number): void {
  try {
    storage()?.removeItem(draftStorageKey(attemptId))
  } catch {
    // Storage may be blocked (privacy mode). The in-memory save queue still works.
  }
}

/**
 * Load local drafts written before the server acknowledged them.
 * Only question ids and option ids belonging to this attempt are accepted.
 */
export function loadPendingAnswers(state: AttemptState): PendingAnswer[] {
  const store = storage()
  if (!store) {
    return []
  }
  let raw: string | null
  try {
    raw = store.getItem(draftStorageKey(state.attemptId))
  } catch {
    return []
  }
  if (!raw) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      clearPendingAnswers(state.attemptId)
      return []
    }
    const optionsByQuestion = new Map(
      state.questions.map((question) => [
        question.examQuestionId,
        new Set(question.options.map((option) => option.id)),
      ]),
    )
    const restored = new Map<number, PendingAnswer>()
    for (const entry of parsed) {
      if (typeof entry !== 'object' || entry === null) {
        continue
      }
      const candidate = entry as Record<string, unknown>
      const examQuestionId = candidate.examQuestionId
      const selectedOptionIds = candidate.selectedOptionIds
      if (typeof examQuestionId !== 'number' || !Number.isInteger(examQuestionId)) {
        continue
      }
      const allowedOptions = optionsByQuestion.get(examQuestionId)
      if (!allowedOptions || !Array.isArray(selectedOptionIds)) {
        continue
      }
      if (
        !selectedOptionIds.every(
          (id): id is number => typeof id === 'number' && Number.isInteger(id) && allowedOptions.has(id),
        )
      ) {
        continue
      }
      restored.set(examQuestionId, {
        examQuestionId,
        selectedOptionIds: [...new Set(selectedOptionIds)],
      })
    }
    const result = [...restored.values()]
    if (result.length === 0) {
      clearPendingAnswers(state.attemptId)
    }
    return result
  } catch {
    clearPendingAnswers(state.attemptId)
    return []
  }
}

export function savePendingAnswers(attemptId: number, pending: readonly PendingAnswer[]): void {
  const store = storage()
  if (!store) {
    return
  }
  try {
    if (pending.length === 0) {
      store.removeItem(draftStorageKey(attemptId))
      return
    }
    store.setItem(
      draftStorageKey(attemptId),
      JSON.stringify(
        pending.map((item) => ({
          examQuestionId: item.examQuestionId,
          selectedOptionIds: item.selectedOptionIds,
        })),
      ),
    )
  } catch {
    // Quota/privacy failures are non-fatal: keep the in-memory queue and normal retries.
  }
}
