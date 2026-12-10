/**
 * Company logo tile for a contract row, with the company's initial as fallback
 * (insurances have no logo, and a fetched URL can fail).
 *
 * Decorative: every caller prints the name next to it, so it is hidden from
 * assistive technology.
 */

import { useState } from 'react'
import clsx from 'clsx'

interface Props {
  name: string
  imageUrl: string | null
  className?: string
}

export default function ProviderLogo({ name, imageUrl, className }: Props) {
  // Remember the failing URL rather than a boolean, so a new URL gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const tile = clsx('size-6 shrink-0 rounded-[7px] lg:size-9 lg:rounded-[10px]', className)

  if (!imageUrl || failedUrl === imageUrl) {
    return (
      <span
        aria-hidden="true"
        data-logo="initial"
        className={clsx(tile, 'inline-flex select-none items-center justify-center bg-ground-deep text-caption font-extrabold uppercase text-ink-soft lg:text-body')}
      >
        {[...name.trim()][0] ?? '?'}
      </span>
    )
  }

  return (
    <img
      src={imageUrl}
      alt=""
      aria-hidden="true"
      loading="lazy"
      referrerPolicy="no-referrer"
      // Logos are drawn for light backgrounds, so the plate stays white in both themes.
      className={clsx(tile, 'border border-hairline bg-white object-contain p-0.5 lg:p-1')}
      onError={() => setFailedUrl(imageUrl)}
    />
  )
}
