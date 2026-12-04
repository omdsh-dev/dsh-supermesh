import { useEffect, useState } from 'react'

export function useDebouncedValue<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value)
  // keep:effect Debounce rapidly changing filter text before issuing backend queries.
  useEffect(() => {
    const timer = setTimeout(setDebounced, delay, value)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
