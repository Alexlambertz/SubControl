/**
 * AI Chat page — streaming chat interface with subscription and insurance context.
 *
 * Conversations are persisted server-side per user. On desktop the conversation
 * list stays beside the thread; on phone and tablet it opens as a History sheet.
 * "New chat" lives in the shell header (usePageChrome). The in-flight `history`
 * sent with each message is built from local `messages` state, independent of
 * server persistence.
 */

import { useState, useRef, useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNowStrict } from 'date-fns'
import {
  Send,
  Square,
  Trash2,
  Paperclip,
  X,
  FileText,
  Plus,
  MessageSquare,
  History,
  AlertCircle,
} from 'lucide-react'
import { sendChatMessage, chatConversationsApi } from '../api/chat'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Button from '../components/Button'
import Icon from '../components/Icon'
import IconButton from '../components/IconButton'
import Notice from '../components/Notice'
import QueryError from '../components/QueryError'
import Sheet from '../components/Sheet'
import Skeleton from '../components/Skeleton'
import { usePageChrome } from '../state/pageChrome'
import { renderMarkdown } from '../utils/markdown'
import type { ChatMessage, ChatConversationSummary } from '../types'

// SQLite's datetime('now') yields "YYYY-MM-DD HH:MM:SS" in UTC with a space
// separator, not a Date-parseable ISO string — normalize it.
function parseSqliteDate(value: string): Date {
  return new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
}

/** `error` marks a bubble that describes a failure instead of a reply. */
interface DisplayMessage extends ChatMessage {
  error?: 'request' | 'load'
}

const SUGGESTED_PROMPTS = [
  "What's due this month?",
  'Which contracts end soon?',
  'Add Netflix, 12,99 € monthly',
]

export default function Chat() {
  const qc = useQueryClient()

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null)
  const [attachError, setAttachError] = useState<string | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationLoading, setConversationLoading] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ChatConversationSummary | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  // Bumped whenever the visible conversation changes, so a slow load for a
  // previous selection cannot overwrite the current one.
  const loadSeqRef = useRef(0)

  const conversationsQuery = useQuery({
    queryKey: ['chatConversations'],
    queryFn: chatConversationsApi.list,
  })
  const conversations = conversationsQuery.data ?? []

  /** Switching conversation or starting a new chat: abort and detach, so the old request cannot touch the new thread. */
  const detachStream = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const startNewChat = () => {
    detachStream()
    loadSeqRef.current += 1
    setActiveConversationId(null)
    setMessages([])
    setConversationLoading(false)
    setLoading(false)
    setInput('')
    setAttachedFile(null)
    setAttachError(null)
  }

  const deleteMut = useMutation({
    mutationFn: (id: string) => chatConversationsApi.delete(id),
    onSuccess: (_data, id) => {
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['chatConversations'] })
      if (id === activeConversationId) startNewChat()
    },
  })

  const hasMessages = messages.length > 0

  // Header actions are published to the shell. Their callbacks only use stable
  // setters and refs, so re-publishing on hasMessages/loading changes is enough.
  usePageChrome(
    {
      title: 'Chat',
      actions: (
        <>
          {/* Phone: icon only, so the page title keeps room in the header. */}
          <IconButton aria-label="New chat" title="New chat" onClick={() => startNewChat()} className="md:hidden">
            <Icon icon={Plus} />
          </IconButton>
          <Button variant="ghost" size="sm" className="max-md:hidden" onClick={() => startNewChat()}>
            <Icon icon={Plus} />
            New chat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="max-[359px]:w-11 max-[359px]:px-0 md:hidden"
            onClick={() => setHistoryOpen(true)}
          >
            <Icon icon={History} />
            <span className="max-[359px]:sr-only">History</span>
          </Button>
        </>
      ),
    },
    [hasMessages, loading],
  )

  // Auto-resize textarea to fit content (min 1 row, max 240px)
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [input])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: loading ? 'auto' : 'smooth' })
  }, [messages, loading])

  const handleFileSelect = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setAttachError('Only .csv files are supported.')
      return
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      const content = e.target?.result as string
      setAttachError(null)
      setAttachedFile({ name: file.name, content })
    }
    reader.onerror = () => setAttachError(`Couldn’t read ${file.name}.`)
    reader.readAsText(file)
  }

  /** Stop button: abort, but keep the ref so send()'s catch/finally clean up the thread. */
  const cancelStream = () => {
    abortRef.current?.abort()
  }

  /** Sends the typed input, or `override` when a suggested prompt was chosen. */
  const send = async (override?: string) => {
    const text = (override ?? input).trim()
    if ((!text && !attachedFile) || loading) return

    // Capture completed history before mutating state
    const history = messages
      .filter((m) => m.content && !m.error) // skip placeholders and failure notices
      .map((m) => ({ role: m.role, content: m.content }))

    const csvContent = attachedFile?.content ?? undefined
    const userLabel = text
      ? attachedFile ? `${text}\n📎 ${attachedFile.name}` : text
      : `📎 ${attachedFile!.name}`

    const controller = new AbortController()
    abortRef.current = controller

    setInput('')
    setAttachError(null)
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: userLabel },
      { role: 'assistant', content: '' },
    ])
    setLoading(true)

    try {
      await sendChatMessage(
        {
          message: text || `Please process the attached CSV file.`,
          history,
          csv_content: csvContent,
          conversation_id: activeConversationId ?? undefined,
        },
        (chunk) => {
          setMessages((prev) => {
            const updated = [...prev]
            const last = updated[updated.length - 1]
            if (last.role === 'assistant') {
              updated[updated.length - 1] = { ...last, content: last.content + chunk }
            }
            return updated
          })
        },
        () => {
          setLoading(false)
          qc.invalidateQueries({ queryKey: ['chatConversations'] })
        },
        controller.signal,
        (id) => {
          setActiveConversationId(id)
          qc.invalidateQueries({ queryKey: ['chatConversations'] })
        },
      )
    } catch {
      // Only update the thread if this request is still the current one.
      if (abortRef.current === controller) {
        if (controller.signal.aborted) {
          // Stopped by the user: drop an empty placeholder, keep partial text.
          setMessages((prev) => {
            const last = prev[prev.length - 1]
            return last?.role === 'assistant' && last.content === '' ? prev.slice(0, -1) : prev
          })
        } else {
          setMessages((prev) => {
            const updated = [...prev]
            const last = updated[updated.length - 1]
            if (last?.role === 'assistant' && last.content === '') {
              updated[updated.length - 1] = { ...last, error: 'request' }
            }
            return updated
          })
        }
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
        setLoading(false)
      }
      qc.invalidateQueries({ queryKey: ['chatConversations'] })
    }
  }

  const openConversation = async (id: string) => {
    if (id === activeConversationId) return
    detachStream()
    const seq = ++loadSeqRef.current
    setLoading(false)
    setInput('')
    setAttachedFile(null)
    setAttachError(null)
    setActiveConversationId(id)
    setMessages([])
    setConversationLoading(true)
    try {
      const detail = await chatConversationsApi.get(id)
      if (seq !== loadSeqRef.current) return
      setMessages(detail.messages.map((m) => ({ role: m.role, content: m.content })))
    } catch {
      if (seq !== loadSeqRef.current) return
      setMessages([{ role: 'assistant', content: '', error: 'load' }])
    } finally {
      if (seq === loadSeqRef.current) setConversationLoading(false)
    }
  }

  const closeDelete = () => {
    deleteMut.reset()
    setDeleteTarget(null)
  }

  const conversationsList = conversationsQuery.isError ? (
    <QueryError what="conversations" onRetry={() => conversationsQuery.refetch()} />
  ) : conversationsQuery.isPending ? (
    <div className="space-y-2 px-3 py-2">
      <p role="status" className="sr-only">
        Loading conversations…
      </p>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  ) : conversations.length === 0 ? (
    <p className="px-3 py-8 text-center text-body text-ink-muted">No conversations yet.</p>
  ) : (
    <ul className="space-y-1">
      {conversations.map((c) => {
        const active = c.id === activeConversationId
        return (
          <li
            key={c.id}
            className={`group flex items-start gap-1 rounded-field transition-colors ${
              active ? 'bg-action-soft text-action-text' : 'text-ink-soft hover:bg-ground-deep'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(false)
                void openConversation(c.id)
              }}
              aria-current={active ? 'true' : undefined}
              className="flex min-w-0 flex-1 items-start gap-2 rounded-field px-3 py-2.5 text-left"
            >
              <MessageSquare size={16} className="mt-0.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-bold">{c.title}</span>
                <span className="block text-caption text-ink-muted">
                  {formatDistanceToNowStrict(parseSqliteDate(c.updated_at), { addSuffix: true })}
                </span>
              </span>
            </button>
            <IconButton
              onClick={() => {
                deleteMut.reset()
                setDeleteTarget(c)
              }}
              aria-label={`Delete conversation ${c.title}`}
              title="Delete conversation"
              className="-ml-1 opacity-100 hover:text-danger pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100"
            >
              <Icon icon={Trash2} />
            </IconButton>
          </li>
        )
      })}
    </ul>
  )

  const renderBody = (msg: DisplayMessage, isStreamingPlaceholder: boolean): ReactNode => {
    if (msg.error === 'request') {
      return (
        <p role="alert" className="flex items-start gap-2">
          <Icon icon={AlertCircle} className="mt-0.5 text-danger" />
          <span>
            Couldn’t get a response.{' '}
            <Link to="/settings" className="font-bold text-action-text underline underline-offset-[3px]">
              Check your AI settings
            </Link>
          </span>
        </p>
      )
    }
    if (msg.error === 'load') {
      return (
        <p role="alert" className="flex items-start gap-2">
          <Icon icon={AlertCircle} className="mt-0.5 text-danger" />
          <span>Couldn’t load this conversation.</span>
        </p>
      )
    }
    if (msg.role === 'user') {
      return <span className="whitespace-pre-wrap">{msg.content}</span>
    }
    if (isStreamingPlaceholder) {
      return '…'
    }
    return <div className="space-y-2">{renderMarkdown(msg.content)}</div>
  }

  const canSend = Boolean(input.trim() || attachedFile)

  return (
    <div className="flex h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] gap-6 lg:h-[calc(100dvh-8.75rem)]">
      {/* Chat column: the thread scrolls inside; the input bar stays in view above the bottom bar. */}
      <section className="flex min-w-0 max-w-3xl flex-1 flex-col" aria-label="Chat">
        {/* Messages */}
        <div
          role="log"
          aria-live="polite"
          aria-busy={loading}
          aria-label="Conversation"
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain py-2"
          data-testid="chat-thread"
        >
          {conversationLoading && (
            <div className="space-y-3 py-4">
              <p role="status" className="sr-only">
                Loading conversation…
              </p>
              <Skeleton className="ml-auto h-12 w-2/3 rounded-card" />
              <Skeleton className="h-20 w-4/5 rounded-card" />
            </div>
          )}

          {!conversationLoading && messages.length === 0 && (
            <EmptyState
              action={
                <div className="flex w-full max-w-md flex-col gap-2">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <Button
                      key={prompt}
                      variant="secondary"
                      fullWidth
                      disabled={loading}
                      onClick={() => void send(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              }
            >
              Ask about your contracts, or add one in plain words.
            </EmptyState>
          )}

          {messages.map((msg, i) => {
            const isUser = msg.role === 'user'
            const isStreamingPlaceholder = loading && i === messages.length - 1 && !msg.content
            return (
              <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  data-role={msg.role}
                  className={`max-w-[85%] rounded-card px-4 py-3 text-body leading-relaxed md:max-w-[75%] ${
                    isUser
                      ? 'rounded-tr-md bg-ground-deep text-ink'
                      : 'rounded-tl-md bg-surface text-ink shadow-card'
                  }`}
                >
                  {renderBody(msg, isStreamingPlaceholder)}
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="shrink-0 space-y-2 rounded-card bg-surface p-3 shadow-card focus-within:ring-2 focus-within:ring-focus">
          {attachedFile && (
            <div className="flex w-fit max-w-full items-center gap-1 rounded-full bg-ground-deep py-1 pl-3 pr-1">
              <Icon icon={FileText} className="shrink-0 text-ink-soft" />
              <span className="max-w-[200px] truncate text-caption font-bold text-ink">
                {attachedFile.name}
              </span>
              <IconButton
                onClick={() => setAttachedFile(null)}
                aria-label={`Remove ${attachedFile.name}`}
                className="size-11 -my-2"
              >
                <Icon icon={X} />
              </IconButton>
            </div>
          )}

          {attachError && <Notice variant="danger">{attachError}</Notice>}

          <div className="flex items-end gap-2">
            <IconButton
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              aria-label="Attach CSV file"
              title="Attach CSV file"
              className="self-end"
            >
              <Icon icon={Paperclip} />
            </IconButton>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFileSelect(file)
                e.target.value = ''
              }}
            />

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // Enter confirms an IME composition (CJK input); it must not send.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send()
                }
              }}
              aria-label="Message"
              placeholder={
                attachedFile
                  ? 'Describe what to do with this file, or just press Send…'
                  : 'Ask about your contracts…'
              }
              rows={1}
              className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-body text-ink outline-none! placeholder:text-ink-muted"
              style={{ maxHeight: '240px', overflowY: 'auto' }}
            />

            {loading ? (
              <button
                type="button"
                onClick={cancelStream}
                aria-label="Stop response"
                title="Stop response"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-action text-white transition-[transform,filter] duration-(--duration-press) ease-out-quart hover:brightness-90 active:scale-[0.98]"
              >
                <Icon icon={Square} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void send()}
                disabled={!canSend}
                aria-label="Send"
                title="Send"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-action text-white transition-[transform,filter] duration-(--duration-press) ease-out-quart hover:brightness-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100"
              >
                <Icon icon={Send} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Desktop: the conversation list stays beside the thread. */}
      <aside
        aria-label="Conversations"
        className="hidden w-64 shrink-0 flex-col md:flex"
      >
        <h2 className="mb-2 px-3 text-body font-bold text-ink-soft">Conversations</h2>
        <div className="min-h-0 flex-1 overflow-y-auto">{conversationsList}</div>
      </aside>

      {/* Phone and tablet: history opens as a sheet. Hidden while a delete confirmation is open. */}
      {historyOpen && !deleteTarget && (
        <Sheet title="Chat history" onClose={() => setHistoryOpen(false)} widthClass="md:max-w-md">
          <div className="space-y-3">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                startNewChat()
                setHistoryOpen(false)
              }}
            >
              <Icon icon={Plus} />
              New chat
            </Button>
            {conversationsList}
          </div>
        </Sheet>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete conversation"
          message={`Delete "${deleteTarget.title}"? This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteMut.isPending}
          error={deleteMut.isError ? 'Couldn’t delete this conversation. Try again.' : null}
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={closeDelete}
        />
      )}
    </div>
  )
}
