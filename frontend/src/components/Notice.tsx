import type { ReactNode } from 'react'
import clsx from 'clsx'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react'
import Icon from './Icon'

export type NoticeVariant = 'info' | 'success' | 'warning' | 'danger'

interface Props {
  variant?: NoticeVariant
  title?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}

const STYLE: Record<NoticeVariant, { box: string; icon: string; glyph: LucideIcon }> = {
  info: { box: 'bg-ground-deep', icon: 'text-ink-soft', glyph: Info },
  success: { box: 'bg-success-soft', icon: 'text-success', glyph: CheckCircle2 },
  warning: { box: 'bg-warning-soft', icon: 'text-warning', glyph: AlertTriangle },
  danger: { box: 'bg-danger-soft', icon: 'text-danger', glyph: AlertCircle },
}

export default function Notice({ variant = 'info', title, children, action, className }: Props) {
  const s = STYLE[variant]
  const urgent = variant === 'danger' || variant === 'warning'
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={clsx('flex items-start gap-3 rounded-field px-4 py-3 text-body text-ink', s.box, className)}
    >
      <Icon icon={s.glyph} className={clsx('mt-0.5 shrink-0', s.icon)} />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-bold">{title}</p> : null}
        <div>{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
