import { useEffect, useState } from 'react'

/** Whole seconds since `startedAt` while `active`; 0 otherwise. Ticks once a second. */
export function useElapsedSeconds(active: boolean, startedAt: number): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])

  return active ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
}
