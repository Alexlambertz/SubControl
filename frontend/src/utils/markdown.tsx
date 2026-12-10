import type { ReactNode } from 'react'

// ---------------------------------------------------------------------------
// Assistant markdown. Built as React elements (no innerHTML), so model output
// is always escaped. Supports paragraphs, lists, headings, fenced code,
// **bold**, `code` and [links](https://…) (http/https/mailto only; anything else
// stays plain text). Tables are shown as plain text.
// ---------------------------------------------------------------------------

export function renderInline(text: string, keyBase: string): ReactNode[] {
  // Split keeps delimiters at odd indices.
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g).map((part, i) => {
    const key = `${keyBase}-${i}`
    if (i % 2 === 1) {
      if (part.startsWith('[')) {
        const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (m && /^(https?:\/\/|mailto:)/i.test(m[2])) {
          return (
            <a
              key={key}
              href={m[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-action-text underline underline-offset-[3px] hover:brightness-90"
            >
              {m[1]}
            </a>
          )
        }
        return <span key={key}>{part}</span>
      }
      return part.startsWith('**') ? (
        <strong key={key}>{part.slice(2, -2)}</strong>
      ) : (
        <code key={key} className="rounded bg-ground-deep px-1 py-0.5 text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      )
    }
    return part ? <span key={key}>{part}</span> : null
  })
}

const BULLET_RE = /^\s*[-*•]\s+(.*)$/
const ORDERED_RE = /^\s*\d+[.)]\s+(.*)$/
const HEADING_RE = /^#{1,3}\s+(.*)$/
const FENCE_RE = /^\s*```/

export function renderMarkdown(source: string): ReactNode[] {
  const out: ReactNode[] = []
  let k = 0
  const nextKey = () => `md-${k++}`

  let para: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let fence: string[] | null = null

  const flushPara = () => {
    if (para.length === 0) return
    const key = nextKey()
    out.push(
      <p key={key} className="whitespace-pre-wrap">
        {renderInline(para.join('\n'), key)}
      </p>,
    )
    para = []
  }

  const flushList = () => {
    if (!list) return
    const key = nextKey()
    const items = list.items.map((item, i) => (
      <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
    ))
    out.push(
      list.ordered ? (
        <ol key={key} className="list-decimal pl-5 space-y-1">{items}</ol>
      ) : (
        <ul key={key} className="list-disc pl-5 space-y-1">{items}</ul>
      ),
    )
    list = null
  }

  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (fence !== null) {
      if (FENCE_RE.test(line)) {
        const key = nextKey()
        out.push(
          <pre key={key} className="overflow-x-auto rounded-field bg-ground-deep p-3 text-caption">
            <code>{fence.join('\n')}</code>
          </pre>,
        )
        fence = null
      } else {
        fence.push(line)
      }
      continue
    }

    if (FENCE_RE.test(line)) {
      flushPara()
      flushList()
      fence = []
      continue
    }

    const bullet = BULLET_RE.exec(line)
    const ordered = bullet ? null : ORDERED_RE.exec(line)
    if (bullet || ordered) {
      flushPara()
      const isOrdered = ordered !== null
      const item = (bullet ?? ordered)![1]
      if (list && list.ordered !== isOrdered) flushList()
      if (!list) list = { ordered: isOrdered, items: [] }
      list.items.push(item)
      continue
    }

    flushList()
    if (line.trim() === '') {
      flushPara()
      continue
    }

    const heading = HEADING_RE.exec(line)
    if (heading) {
      flushPara()
      const key = nextKey()
      out.push(
        <p key={key} className="font-semibold">
          {renderInline(heading[1], key)}
        </p>,
      )
      continue
    }

    para.push(line)
  }

  flushPara()
  flushList()
  if (fence !== null) {
    const key = nextKey()
    out.push(
      <pre key={key} className="overflow-x-auto rounded-field bg-ground-deep p-3 text-caption">
        <code>{fence.join('\n')}</code>
      </pre>,
    )
  }
  return out
}
