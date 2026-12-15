import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAutoSubmitOnExpiry } from './useAutoSubmitOnExpiry'

describe('useAutoSubmitOnExpiry', () => {
  it('fires once after the trigger becomes true', () => {
    const submit = vi.fn()
    const { rerender } = renderHook(
      ({ trigger }) => useAutoSubmitOnExpiry(trigger, submit),
      { initialProps: { trigger: false } },
    )
    expect(submit).not.toHaveBeenCalled()

    rerender({ trigger: true })
    expect(submit).toHaveBeenCalledTimes(1)

    rerender({ trigger: true })
    rerender({ trigger: false })
    rerender({ trigger: true })
    expect(submit).toHaveBeenCalledTimes(1)
  })
})
