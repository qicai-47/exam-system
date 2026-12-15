import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCountdown } from './useCountdown'

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T02:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts down and becomes expired at the deadline', () => {
    const { result } = renderHook(() => useCountdown('2026-12-20T02:05:00Z', 0))
    expect(result.current.remainingSeconds).toBe(300)
    expect(result.current.expired).toBe(false)

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(result.current.remainingSeconds).toBe(298)

    act(() => {
      vi.advanceTimersByTime(298000)
    })
    expect(result.current.remainingSeconds).toBe(0)
    expect(result.current.expired).toBe(true)
  })

  it('applies the server clock offset', () => {
    const { result } = renderHook(() => useCountdown('2026-12-20T02:05:00Z', -10000))
    expect(result.current.remainingSeconds).toBe(310)

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(result.current.remainingSeconds).toBe(300)
  })
})
