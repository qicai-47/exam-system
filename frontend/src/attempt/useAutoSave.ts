import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import type { SaveAnswerResponse } from '../api/types'

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface PendingAnswer {
  examQuestionId: number
  selectedOptionIds: number[]
}

export interface UseAutoSaveOptions {
  save: (payload: PendingAnswer) => Promise<SaveAnswerResponse>
  onSaved?: (response: SaveAnswerResponse) => void
  /** Optional optimistic-copy hook: receives all unacknowledged answers until the server saves them. */
  onPendingChange?: (pending: PendingAnswer[]) => void
  /** Unsaved answers recovered from local storage; they are resent as soon as the hook mounts. */
  initialPending?: PendingAnswer[]
  debounceMs?: number
  retryBaseDelayMs?: number
  maxRetryDelayMs?: number
}

export interface AutoSaveController {
  status: AutoSaveStatus
  error: unknown
  queueAnswer: (examQuestionId: number, selectedOptionIds: number[]) => void
  retryNow: () => void
}

function isRetryable(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status >= 500
  }
  return true
}

/**
 * Keeps the latest unsaved value per question and sends them one at a time.
 * A question can change while a previous save is in flight; the newer value
 * stays queued and is sent after the current request settles. Network failures
 * retry with exponential backoff, while 4xx responses (deadline, validation,
 * submitted attempt) stop the queue instead of retrying forever.
 */
export function useAutoSave(options: UseAutoSaveOptions): AutoSaveController {
  const [status, setStatus] = useState<AutoSaveStatus>(() =>
    options.initialPending && options.initialPending.length > 0 ? 'saving' : 'idle',
  )
  const [error, setError] = useState<unknown>(null)
  const pendingRef = useRef<Map<number, number[]>>(
    new Map((options.initialPending ?? []).map((item) => [item.examQuestionId, [...item.selectedOptionIds]])),
  )
  const activeRef = useRef<PendingAnswer | null>(null)
  const flushRef = useRef<() => Promise<void>>(async () => {})
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef(false)
  const retryDelayRef = useRef(options.retryBaseDelayMs ?? 1000)
  const saveRef = useRef(options.save)
  const onSavedRef = useRef(options.onSaved)
  const onPendingChangeRef = useRef(options.onPendingChange)
  const debounceMs = options.debounceMs ?? 400
  const retryBaseDelayMs = options.retryBaseDelayMs ?? 1000
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 30000

  useEffect(() => {
    saveRef.current = options.save
  }, [options.save])

  useEffect(() => {
    onSavedRef.current = options.onSaved
  }, [options.onSaved])

  useEffect(() => {
    onPendingChangeRef.current = options.onPendingChange
  }, [options.onPendingChange])

  useEffect(() => {
    if (pendingRef.current.size > 0) {
      // A local draft survived a refresh: resend it immediately instead of waiting for another edit.
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void flushRef.current()
      }, 0)
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  function schedule(delay: number) {
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void flush()
    }, delay)
  }

  function persistPending() {
    if (!onPendingChangeRef.current) {
      return
    }
    const snapshot = new Map<number, number[]>()
    if (activeRef.current) {
      snapshot.set(activeRef.current.examQuestionId, [...activeRef.current.selectedOptionIds])
    }
    // A newer edit for the same question wins over the in-flight older value.
    for (const [examQuestionId, selectedOptionIds] of pendingRef.current) {
      snapshot.set(examQuestionId, [...selectedOptionIds])
    }
    onPendingChangeRef.current(
      [...snapshot.entries()].map(([examQuestionId, selectedOptionIds]) => ({
        examQuestionId,
        selectedOptionIds,
      })),
    )
  }

  async function flush() {
    if (inFlightRef.current) {
      return
    }
    timerRef.current = null
    const pending = pendingRef.current
    if (pending.size === 0) {
      setStatus('saved')
      return
    }
    const next = pending.entries().next().value as [number, number[]]
    const [examQuestionId, selectedOptionIds] = next
    pending.delete(examQuestionId)
    activeRef.current = { examQuestionId, selectedOptionIds }
    persistPending()
    inFlightRef.current = true
    setStatus('saving')
    setError(null)

    try {
      const response = await saveRef.current({ examQuestionId, selectedOptionIds })
      retryDelayRef.current = retryBaseDelayMs
      activeRef.current = null
      persistPending()
      onSavedRef.current?.(response)
      if (pending.size > 0) {
        schedule(debounceMs)
      } else {
        setStatus('saved')
      }
    } catch (failure) {
      setError(failure)
      activeRef.current = null
      if (!pending.has(examQuestionId)) {
        pending.set(examQuestionId, selectedOptionIds)
      }
      persistPending()
      setStatus('error')
      if (isRetryable(failure)) {
        const delay = retryDelayRef.current
        retryDelayRef.current = Math.min(maxRetryDelayMs, delay * 2)
        schedule(delay)
      }
    } finally {
      inFlightRef.current = false
    }
  }

  function queueAnswer(examQuestionId: number, selectedOptionIds: number[]) {
    pendingRef.current.set(examQuestionId, [...selectedOptionIds])
    persistPending()
    setStatus('saving')
    setError(null)
    if (!inFlightRef.current) {
      schedule(debounceMs)
    }
  }

  function retryNow() {
    if (inFlightRef.current) {
      return
    }
    schedule(0)
  }

  useEffect(() => {
    flushRef.current = flush
  })

  return { status, error, queueAnswer, retryNow }
}
