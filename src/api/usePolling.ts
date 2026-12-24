import { useCallback, useEffect, useRef, useState } from 'react'
import { errorCode } from './client'

const POLL_INTERVAL_MS = 3_000

/** Loads data now, every few seconds, and when the tab becomes visible again. Keeps the last good data on errors. */
export function usePolling<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latestRequest = useRef(0)

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current
    try {
      const next = await load()
      if (request !== latestRequest.current) return
      setData(next)
      setError(null)
    } catch (cause) {
      if (request === latestRequest.current) setError(errorCode(cause))
    }
  }, [load])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    let isFirst = true
    const tick = async () => {
      if (!document.hidden || isFirst) await refresh()
      isFirst = false
      if (!stopped) timer = setTimeout(tick, POLL_INTERVAL_MS)
    }
    const onVisible = () => {
      if (!document.hidden) void refresh()
    }
    void tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      latestRequest.current++
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return { data, error, refresh }
}
