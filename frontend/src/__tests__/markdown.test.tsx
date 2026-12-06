import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { renderMarkdown } from '../utils/markdown'

function html(src: string): HTMLElement {
  const { container } = render(<div>{renderMarkdown(src)}</div>)
  return container
}

describe('renderMarkdown', () => {
  it('renders https links safely', () => {
    const a = html('see [docs](https://example.com/x)').querySelector('a')
    expect(a?.getAttribute('href')).toBe('https://example.com/x')
    expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a?.getAttribute('target')).toBe('_blank')
  })

  it('never turns javascript: or data: URLs into links', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html;base64,AAAA', 'vbscript:x']) {
      const c = html(`[click](${bad})`)
      expect(c.querySelector('a')).toBeNull()
      expect(c.textContent).toContain('click')
    }
  })

  it('escapes raw HTML from the model', () => {
    const c = html('<img src=x onerror=alert(1)> **bold**')
    expect(c.querySelector('img')).toBeNull()
    expect(c.querySelector('strong')?.textContent).toBe('bold')
  })

  it('renders lists and code', () => {
    const c = html('- one\n- two\n\n`x`')
    expect(c.querySelectorAll('li')).toHaveLength(2)
    expect(c.querySelector('code')?.textContent).toBe('x')
  })
})
