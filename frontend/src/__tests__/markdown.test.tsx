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

  it('allows mailto links', () => {
    const a = html('[mail](mailto:someone@example.com)').querySelector('a')
    expect(a?.getAttribute('href')).toBe('mailto:someone@example.com')
  })

  it('keeps unsafe links as plain text inside list items and headings too', () => {
    const list = html('- [bad](javascript:alert(1))\n- ok')
    expect(list.querySelector('a')).toBeNull()
    expect(list.querySelectorAll('li')[0].textContent).toBe('[bad](javascript:alert(1))')

    const heading = html('## [bad](data:text/html,hi)')
    expect(heading.querySelector('a')).toBeNull()
    expect(heading.textContent).toContain('[bad](data:text/html,hi)')
  })

  it('renders bold and inline code inside paragraphs', () => {
    const c = html('Pay **12,99 €** for `Netflix`')
    expect(c.querySelector('strong')?.textContent).toBe('12,99 €')
    expect(c.querySelector('code')?.textContent).toBe('Netflix')
  })

  it('keeps fenced code literal, without parsing markdown inside', () => {
    const c = html('```\n**not bold** [x](https://example.com)\n```')
    expect(c.querySelector('pre code')?.textContent).toBe('**not bold** [x](https://example.com)')
    expect(c.querySelector('strong')).toBeNull()
    expect(c.querySelector('a')).toBeNull()
  })

  it('renders ordered lists and headings', () => {
    const c = html('1. first\n2. second\n\n## Summary')
    expect(c.querySelector('ol')?.querySelectorAll('li')).toHaveLength(2)
    expect(c.textContent).toContain('Summary')
    expect(c.querySelector('h1, h2, h3')).toBeNull()
  })

  it('leaves unmatched emphasis markers as text', () => {
    expect(html('a **b').textContent).toBe('a **b')
  })

  it('does not render table syntax as a table', () => {
    const c = html('| a | b |\n| - | - |')
    expect(c.querySelector('table')).toBeNull()
    expect(c.textContent).toContain('| a | b |')
  })
})
