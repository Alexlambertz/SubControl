/**
 * Accessible confirmation dialog (alertdialog) built on <Modal>.
 *
 * `pending` disables both buttons (no double submit); `error` keeps the dialog
 * open and tells the user why the action failed.
 */

import { useRef } from 'react'
import { AlertTriangle } from 'lucide-react'
import Modal from './Modal'
import Button from './Button'
import Icon from './Icon'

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
        <div className="mb-3 flex items-center gap-3">
          {danger && <Icon icon={AlertTriangle} size={22} className="shrink-0 text-danger" />}
          <p className="text-title font-extrabold text-ink">{title}</p>
        </div>
        <p className="mb-6 text-body text-ink-soft">{message}</p>
        {error ? (
          <p role="alert" className="mb-4 text-body font-bold text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={pending}>
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
