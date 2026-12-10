/**
 * /settings itself. Desktop lands on the first section (side tabs are visible).
 * Phone shows the section list (rendered by SettingsLayout) for admins;
 * non-admins have only Buckets, so they go straight there.
 */
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useIsDesktop } from './useIsDesktop'
import { visibleSections } from './sections'

export default function SettingsIndex() {
  const { user } = useAuth()
  const isDesktop = useIsDesktop()
  const isAdmin = !!user?.is_admin
  if (!isAdmin || isDesktop) {
    const first = visibleSections(isAdmin)[0]?.id ?? 'buckets'
    return <Navigate to={first} replace />
  }
  return null
}
