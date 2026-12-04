import { useEffect, useState } from 'react'

type SetParams = (
  next: URLSearchParams | ((current: URLSearchParams) => URLSearchParams),
  options?: { replace?: boolean },
) => void

export function writeParams(
  current: URLSearchParams,
  patch: Record<string, string | null | undefined>,
  defaults: Record<string, string> = {},
) {
  const next = new URLSearchParams(current)
  for (const [key, raw] of Object.entries(patch)) {
    const value = raw?.trim() ?? ''
    if (!value || value === (defaults[key] ?? '')) next.delete(key)
    else next.set(key, value)
  }
  return next
}

export function useDebouncedParam(params: URLSearchParams, setParams: SetParams, key = 'q') {
  const urlValue = params.get(key) ?? ''
  const [value, setValue] = useState(urlValue)

  useEffect(() => {
    setValue(urlValue)
  }, [urlValue])

  useEffect(() => {
    const trimmed = value.trim()
    if (trimmed === urlValue) return
    const timer = window.setTimeout(() => {
      setParams((current) => writeParams(current, { [key]: trimmed }), { replace: true })
    }, 280)
    return () => window.clearTimeout(timer)
  }, [value, urlValue, key, setParams])

  return [value, setValue] as const
}
