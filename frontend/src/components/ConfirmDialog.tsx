/**
 * Accessible confirmation dialog (alertdialog) built on <Modal>.
 *
 * `pending` disables both buttons (no double submit); `error` keeps the dialog
 * open and tells the user why the action failed.
 */

import { useRef } from 'react'
import { AlertTriangle } from 'lucide-react'
import Modal from './Modal'

interface Props {
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
  confirmLabel?: string
  danger?: boolean
  pending?: boolean
  error?: string | null
}

export default function ConfirmDialog({
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel = 'Confirm',
  danger = true,
  pending = false,
  error = null,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      title={title}
      onClose={onCancel}
      role="alertdialog"
      description={message}
      widthClass="max-w-sm"
      busy={pending}
      hideClose
      hideTitle
      initialFocusRef={cancelRef}
    >
      <div className="p-6">
        <div className="flex items-center gap-3 mb-4">
          {danger && <AlertTriangle className="text-red-600 shrink-0" size={24} aria-hidden="true" />}
          <p className="text-lg font-semibold text-gray-900">{title}</p>
        </div>
        <p className="text-sm text-gray-600 mb-6">{message}</p>
        {error ? (
          <p role="alert" className="text-sm text-red-700 mb-4">
            {error}
          </p>
        ) : null}
        <div className="flex gap-3 justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="px-4 py-2.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={`px-4 py-2.5 text-sm rounded-lg font-medium transition disabled:opacity-60 ${
              danger
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {pending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
