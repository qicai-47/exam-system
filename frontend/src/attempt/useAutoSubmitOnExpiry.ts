import { useEffect, useRef } from 'react'

/**
 * Fires the submit callback at most once when the trigger becomes true.
 * Changing answers or re-rendering after the deadline must not submit twice.
 */
export function useAutoSubmitOnExpiry(trigger: boolean, submit: () => void) {
  const firedRef = useRef(false)

  useEffect(() => {
    if (!trigger || firedRef.current) {
      return
    }
    firedRef.current = true
    submit()
  }, [trigger, submit])
}
