import clsx from 'clsx'

export default function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={clsx('skeleton rounded-field', className ?? 'h-4 w-full')} />
}
