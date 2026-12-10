import type { ComponentPropsWithoutRef, ElementType } from 'react'
import clsx from 'clsx'

type Props<T extends ElementType> = { as?: T } & Omit<ComponentPropsWithoutRef<T>, 'as'>

/** One idea per card. Never nest a Card inside a Card. */
export default function Card<T extends ElementType = 'div'>({ as, className, ...rest }: Props<T>) {
  const Tag: ElementType = as ?? 'div'
  return (
    <Tag
      className={clsx('rounded-card bg-surface p-4 shadow-card sm:p-5', className)}
      {...rest}
    />
  )
}
