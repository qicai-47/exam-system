import { useEffect, useState } from 'react'

export interface CountdownState {
  remainingSeconds: number
  expired: boolean
}

export function useCountdown(deadlineAt: string | null, serverOffsetMs: number): CountdownState {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!deadlineAt) {
      return
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [deadlineAt])

  if (!deadlineAt) {
    return { remainingSeconds: 0, expired: false }
  }
  const deadlineMs = Date.parse(deadlineAt)
  if (Number.isNaN(deadlineMs)) {
    return { remainingSeconds: 0, expired: false }
  }
  const remainingMs = deadlineMs - (now + serverOffsetMs)
  if (remainingMs <= 0) {
    return { remainingSeconds: 0, expired: true }
  }
  return { remainingSeconds: Math.ceil(remainingMs / 1000), expired: false }
}
