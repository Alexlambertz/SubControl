import type { ReactNode } from 'react'
import clsx from 'clsx'

interface Props {
  children: ReactNode
  action?: ReactNode
  className?: string
}

export default function EmptyState({ children, action, className }: Props) {
  return (
    <div className={clsx('flex flex-col items-center gap-4 px-4 py-10 text-center', className)}>
      <p className="max-w-[40ch] text-lead font-medium text-ink-soft">{children}</p>
      {action}
    </div>
  )
}
