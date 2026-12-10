import type { LucideIcon, LucideProps } from 'lucide-react'

type Props = Omit<LucideProps, 'size' | 'strokeWidth' | 'aria-hidden'> & {
  icon: LucideIcon
  size?: 20 | 22
}

export default function Icon({ icon: Glyph, size = 20, ...rest }: Props) {
  return <Glyph size={size} strokeWidth={1.75} aria-hidden="true" {...rest} />
}
