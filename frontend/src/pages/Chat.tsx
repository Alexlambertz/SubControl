/**
 * AI Chat page — streaming chat interface with subscription and insurance context.
 *
 * Conversations are persisted server-side per user. The right-hand sidebar
 * lists recent conversations so they can be reopened; on small screens the
 * same list opens in a History dialog. "New chat" starts a fresh one. The
 * in-flight `history` sent with each message is still built from local
 * `messages` state (unchanged), independent of server persistence.
 */

import { useState, useRef, useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNowStrict } from 'date-fns'
import {
  Send,
  Square,
  Bot,
  User,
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
import Modal from '../components/Modal'
import QueryError from '../components/QueryError'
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

  const deleteMut = useMutation({
    mutationFn: (id: string) => chatConversationsApi.delete(id),
    onSuccess: (_data, id) => {
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['chatConversations'] })
      if (id === activeConversationId) startNewChat()
    },
  })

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

  const cancelStream = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const send = async () => {
    const text = input.trim()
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

  const startNewChat = () => {
    cancelStream()
    loadSeqRef.current += 1
    setActiveConversationId(null)
    setMessages([])
    setConversationLoading(false)
    setLoading(false)
    setInput('')
    setAttachedFile(null)
    setAttachError(null)
  }

  const openConversation = async (id: string) => {
    if (id === activeConversationId) return
    cancelStream()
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
    <p role="status" className="text-xs text-gray-500 text-center py-8">
      Loading…
    </p>
  ) : conversations.length === 0 ? (
    <p className="text-xs text-gray-500 text-center py-8">No conversations yet.</p>
  ) : (
    <ul className="space-y-1">
      {conversations.map((c) => {
        const active = c.id === activeConversationId
        return (
          <li
            key={c.id}
            className={`group flex items-start gap-1 rounded-lg transition ${
              active ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(false)
                void openConversation(c.id)
              }}
              aria-current={active ? 'true' : undefined}
              className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2 text-left"
            >
              <MessageSquare size={14} className="shrink-0 mt-0.5 opacity-60" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm truncate">{c.title}</span>
                <span className="block text-xs text-gray-500">
                  {formatDistanceToNowStrict(parseSqliteDate(c.updated_at), { addSuffix: true })}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                deleteMut.reset()
                setDeleteTarget(c)
              }}
              aria-label={`Delete conversation ${c.title}`}
              title="Delete conversation"
              className="shrink-0 p-2.5 -ml-1 text-gray-500 hover:text-red-600 transition opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100"
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="flex gap-4 h-[calc(100dvh-4rem-2rem)] md:h-[calc(100dvh-4rem-3rem)]">
      {/* Chat column */}
      <div className="flex flex-col flex-1 min-w-0 max-w-3xl">
        {/* Mobile-only toolbar: the history list lives in the sidebar on md+ */}
        <div className="flex items-center justify-between gap-2 mb-2 md:hidden">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-blue-600 transition px-2 py-2 rounded-lg hover:bg-blue-50"
          >
            <History size={14} aria-hidden="true" />
            History
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={startNewChat}
              className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-blue-600 transition px-2 py-2 rounded-lg hover:bg-blue-50"
            >
              <Plus size={13} aria-hidden="true" />
              New chat
            </button>
          )}
        </div>

        {/* Messages */}
        <div
          role="log"
          aria-live="polite"
          aria-busy={loading}
          aria-label="Conversation"
          className="flex-1 min-h-0 overflow-y-auto space-y-4 pb-4"
          data-testid="chat-thread"
        >
          {conversationLoading && (
            <p role="status" className="text-center py-16 text-sm text-gray-500">
              Loading conversation…
            </p>
          )}

          {!conversationLoading && messages.length === 0 && (
            <div className="text-center py-16 text-gray-500">
              <Bot size={40} className="mx-auto mb-3 opacity-50" aria-hidden="true" />
              <p className="text-sm">
                Ask me about your subscriptions and insurance policies, request
                analysis, or add new ones by chat.
              </p>
            </div>
          )}

          {messages.map((msg, i) => {
            const isUser = msg.role === 'user'
            const isStreamingPlaceholder = loading && i === messages.length - 1 && !msg.content

            let body: ReactNode
            if (msg.error === 'request') {
              body = (
                <p role="alert" className="flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                  <span>
                    Failed to get a response.{' '}
                    <Link to="/settings" className="font-medium text-blue-700 underline">
                      Check your AI settings
                    </Link>
                  </span>
                </p>
              )
            } else if (msg.error === 'load') {
              body = (
                <p role="alert" className="flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                  <span>Couldn’t load this conversation.</span>
                </p>
              )
            } else if (isUser) {
              body = <span className="whitespace-pre-wrap">{msg.content}</span>
            } else if (isStreamingPlaceholder) {
              body = '…'
            } else {
              body = <div className="space-y-2">{renderMarkdown(msg.content)}</div>
            }

            return (
              <div
                key={i}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-1">
                    <Bot size={16} className="text-blue-600" aria-hidden="true" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                    isUser
                      ? 'bg-blue-600 text-white rounded-tr-sm'
                      : 'bg-white border border-gray-200 text-gray-800 rounded-tl-sm'
                  }`}
                >
                  {body}
                </div>
                {isUser && (
                  <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center shrink-0 mt-1">
                    <User size={16} className="text-gray-600" aria-hidden="true" />
                  </div>
                )}
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="bg-white rounded-2xl border border-gray-200 p-3 space-y-2 focus-within:ring-2 focus-within:ring-blue-500">
          {/* Attached file chip */}
          {attachedFile && (
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5 w-fit max-w-full">
              <FileText size={14} className="text-blue-600 shrink-0" aria-hidden="true" />
              <span className="text-xs text-blue-700 font-medium truncate max-w-[200px]">
                {attachedFile.name}
              </span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                aria-label={`Remove ${attachedFile.name}`}
                className="p-1 -my-1 text-blue-700 hover:text-blue-900 shrink-0"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          {attachError && (
            <p role="alert" className="text-xs text-red-700">
              {attachError}
            </p>
          )}

          <div className="flex items-end gap-2">
            {/* Paperclip / file attach */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              aria-label="Attach CSV file"
              title="Attach CSV file"
              className="p-2.5 text-gray-500 hover:text-blue-600 disabled:opacity-40 transition shrink-0"
            >
              <Paperclip size={18} aria-hidden="true" />
            </button>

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
                  send()
                }
              }}
              aria-label="Message"
              placeholder={
                attachedFile
                  ? 'Describe what to do with this file, or just press Send…'
                  : 'Ask about your subscriptions…'
              }
              rows={1}
              className="flex-1 resize-none text-sm outline-none text-gray-800 placeholder:text-gray-500 bg-transparent"
              style={{ maxHeight: '240px', overflowY: 'auto' }}
            />

            {loading ? (
              <button
                type="button"
                onClick={cancelStream}
                aria-label="Stop response"
                title="Stop response"
                className="p-2.5 bg-gray-800 text-white rounded-xl hover:bg-gray-900 transition shrink-0"
              >
                <Square size={16} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={send}
                disabled={!input.trim() && !attachedFile}
                aria-label="Send"
                className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-40 transition shrink-0"
              >
                <Send size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Recent conversations sidebar */}
      <div className="hidden md:flex flex-col w-64 shrink-0 border-l border-gray-100 pl-4">
        <button
          type="button"
          onClick={startNewChat}
          className="flex items-center justify-center gap-1.5 text-sm font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl px-3 py-2 mb-3 transition"
        >
          <Plus size={15} aria-hidden="true" />
          New chat
        </button>

        <div className="flex-1 min-h-0 overflow-y-auto">{conversationsList}</div>
      </div>

      {/* Mobile history dialog. Hidden while a delete confirmation is open so
          the two dialogs never stack their Escape handling. */}
      {historyOpen && !deleteTarget && (
        <Modal
          title="Chat history"
          onClose={() => setHistoryOpen(false)}
          widthClass="max-w-md"
        >
          <div className="px-6 pb-6 space-y-3">
            <button
              type="button"
              onClick={() => {
                startNewChat()
                setHistoryOpen(false)
              }}
              className="flex w-full items-center justify-center gap-1.5 text-sm font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl px-3 py-2.5 transition"
            >
              <Plus size={15} aria-hidden="true" />
              New chat
            </button>
            {conversationsList}
          </div>
        </Modal>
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
