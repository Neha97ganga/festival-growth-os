import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../services/api'

/** Load data when `deps` change; `reload` refetches. Stale responses are ignored. */
export function useAsync(loader, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    loader()
      .then((data) => active && setState({ data, error: '', loading: false }))
      .catch((error) => active && setState({ data: null, error: errorMessage(error), loading: false }))
    return () => {
      active = false
    }
    // The caller lists what the loader depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}
