import { describe, expect, it } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import ProviderLogo from '../components/ProviderLogo'

describe('ProviderLogo', () => {
  it('shows the fetched logo without announcing it', () => {
    const { container } = render(<ProviderLogo name="Netflix" imageUrl="https://example.com/n.png" />)
    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe('https://example.com/n.png')
    expect(img?.getAttribute('alt')).toBe('')
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer')
  })

  it('falls back to the initial without a logo', () => {
    const { container } = render(<ProviderLogo name="allianz" imageUrl={null} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('a')
  })

  it('falls back when the image fails, and retries for a new URL', () => {
    const { container, rerender } = render(<ProviderLogo name="Hetzner" imageUrl="https://example.com/bad.png" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.textContent).toBe('H')
    rerender(<ProviderLogo name="Hetzner" imageUrl="https://example.com/good.png" />)
    expect(container.querySelector('img')).not.toBeNull()
  })
})
