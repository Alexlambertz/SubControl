/**
 * Tab bar switching between a bucket's Subscriptions and Insurances pages.
 */

import { NavLink } from 'react-router-dom'
import { CreditCard, Shield } from 'lucide-react'

interface Props {
  bucketId: string
}

const TABS = [
  { path: (id: string) => `/buckets/${id}/subscriptions`, label: 'Subscriptions', icon: CreditCard },
  { path: (id: string) => `/buckets/${id}/insurances`, label: 'Insurances', icon: Shield },
] as const

export default function BucketTabs({ bucketId }: Props) {
  return (
    <nav aria-label="Bucket sections" className="inline-flex rounded-lg bg-gray-100 p-1 w-fit">
      {TABS.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={label}
          to={path(bucketId)}
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-md transition ${
              isActive ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`
          }
        >
          <Icon size={14} aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
