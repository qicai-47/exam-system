import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { SaveAnswerResponse } from '../api/types'
import { useAutoSave } from './useAutoSave'

const saved: SaveAnswerResponse = {
  examQuestionId: 1,
  selectedOptionIds: [10],
  savedAt: '2026-12-20T02:00:00Z',
  serverTime: '2026-12-20T02:00:00Z',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('useAutoSave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('merges rapid edits and serializes saves', async () => {
    const first = deferred<SaveAnswerResponse>()
    const save = vi.fn().mockImplementationOnce(() => first.promise).mockResolvedValue(saved)
    const { result } = renderHook(() => useAutoSave({ save, debounceMs: 500 }))

    act(() => {
      result.current.queueAnswer(1, [10])
      result.current.queueAnswer(1, [11])
    })
    expect(save).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ examQuestionId: 1, selectedOptionIds: [11] })
    expect(result.current.status).toBe('saving')

    act(() => {
      result.current.queueAnswer(1, [12])
      result.current.queueAnswer(1, [13])
    })
    expect(save).toHaveBeenCalledTimes(1)

    await act(async () => {
      first.resolve(saved)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })

    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith({ examQuestionId: 1, selectedOptionIds: [13] })
    expect(result.current.status).toBe('saved')
  })

  it('retries a failed save with backoff', async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(saved)
    const { result } = renderHook(() =>
      useAutoSave({ save, debounceMs: 500, retryBaseDelayMs: 1000, maxRetryDelayMs: 4000 }),
    )

    act(() => {
      result.current.queueAnswer(1, [10])
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('error')
    expect(result.current.error).toBeInstanceOf(Error)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('saved')
  })

  it('does not retry a rejected deadline save', async () => {
    const save = vi
      .fn()
      .mockRejectedValue(new ApiError('考试时间已到', 409, 'EXAM_TIME_UP', []))
    const { result } = renderHook(() => useAutoSave({ save, debounceMs: 500 }))

    act(() => {
      result.current.queueAnswer(1, [10])
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenCalledTimes(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('error')
  })

  it('resends a locally restored pending answer as soon as it mounts', async () => {
    const save = vi.fn().mockResolvedValue(saved)
    const onPendingChange = vi.fn()
    const { result } = renderHook(() =>
      useAutoSave({
        save,
        debounceMs: 500,
        initialPending: [{ examQuestionId: 1, selectedOptionIds: [10] }],
        onPendingChange,
      }),
    )
    expect(result.current.status).toBe('saving')
    expect(save).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ examQuestionId: 1, selectedOptionIds: [10] })
    expect(onPendingChange).toHaveBeenLastCalledWith([])
    expect(result.current.status).toBe('saved')
  })

  it('keeps an optimistic local copy until the server acknowledges it and lets newer edits win', async () => {
    const first = deferred<SaveAnswerResponse>()
    const save = vi.fn().mockImplementationOnce(() => first.promise).mockResolvedValue(saved)
    const onPendingChange = vi.fn()
    const { result } = renderHook(() =>
      useAutoSave({ save, debounceMs: 500, onPendingChange }),
    )

    act(() => {
      result.current.queueAnswer(1, [10])
    })
    expect(onPendingChange).toHaveBeenLastCalledWith([
      { examQuestionId: 1, selectedOptionIds: [10] },
    ])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenCalledTimes(1)
    // Still persisted while the request is in flight and unacknowledged.
    expect(onPendingChange).toHaveBeenLastCalledWith([
      { examQuestionId: 1, selectedOptionIds: [10] },
    ])

    act(() => {
      result.current.queueAnswer(1, [11])
    })
    expect(onPendingChange).toHaveBeenLastCalledWith([
      { examQuestionId: 1, selectedOptionIds: [11] },
    ])
    await act(async () => {
      first.resolve(saved)
    })
    // The newer pending [11] is not erased by the older request's success.
    expect(onPendingChange).toHaveBeenLastCalledWith([
      { examQuestionId: 1, selectedOptionIds: [11] },
    ])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenLastCalledWith({ examQuestionId: 1, selectedOptionIds: [11] })
    expect(onPendingChange).toHaveBeenLastCalledWith([])
  })

  it('retains the optimistic local copy across a failed save until retry succeeds', async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(saved)
    const onPendingChange = vi.fn()
    const { result } = renderHook(() =>
      useAutoSave({ save, debounceMs: 500, retryBaseDelayMs: 1000, onPendingChange }),
    )
    act(() => {
      result.current.queueAnswer(1, [10])
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(onPendingChange).toHaveBeenLastCalledWith([
      { examQuestionId: 1, selectedOptionIds: [10] },
    ])
    expect(result.current.status).toBe('error')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(onPendingChange).toHaveBeenLastCalledWith([])
  })
})
