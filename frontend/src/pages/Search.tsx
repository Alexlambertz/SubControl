/**
 * /search?q=<query> is kept as a redirect: search now lives in the search sheet,
 * and the contracts list filters by the same query.
 */

import { Navigate, useSearchParams } from 'react-router-dom'

export default function Search() {
  const [params] = useSearchParams()
  const q = params.get('q')
  const to = q ? `/contracts?q=${encodeURIComponent(q)}` : '/contracts'
  return <Navigate to={to} replace />
}
