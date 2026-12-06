/**
 * Displays a provider's logo image.
 * Falls back to a generic icon when the URL is missing or fails to load.
 *
 * The logo is decorative: every caller prints the provider name next to it,
 * so the image has an empty alt text instead of repeating the name.
 */

import { useState } from 'react'
import { Building2 } from 'lucide-react'

interface Props {
  name: string | null
  imageUrl: string | null
  size?: number
}

export default function ProviderLogo({ imageUrl, size = 32 }: Props) {
  // Remember the failing URL rather than a boolean, so a new URL gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (!imageUrl || failedUrl === imageUrl) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center rounded-lg bg-gray-100 text-gray-500"
        style={{ width: size, height: size }}
      >
        <Building2 size={size * 0.6} />
      </span>
    )
  }

  return (
    <img
      src={imageUrl}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className="rounded-lg object-contain bg-gray-50"
      onError={() => setFailedUrl(imageUrl)}
    />
  )
}
