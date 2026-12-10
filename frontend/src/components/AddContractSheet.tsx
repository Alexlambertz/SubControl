/** Entry to the add flow: type it in, from a document, or from a CSV. */

import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, FileSpreadsheet, FileText, PencilLine, type LucideIcon } from 'lucide-react'
import { useBucketScope } from '../state/bucketScope'
import ContractSheet from './ContractSheet'
import Icon from './Icon'
import Notice from './Notice'
import Sheet from './Sheet'

interface Props {
  bucketId?: string
  onClose: () => void
}

function Choice({
  icon,
  label,
  description,
  onClick,
}: {
  icon: LucideIcon
  label: string
  description: string
  onClick: () => void
}) {
  const labelId = useId()
  const descId = useId()
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-labelledby={labelId}
        aria-describedby={descId}
        className="flex min-h-20 w-full items-center gap-4 rounded-field px-3 py-4 text-left transition-[transform,background-color] duration-(--duration-press) ease-out-quart hover:bg-ground-deep active:scale-[0.98]"
      >
        <Icon icon={icon} size={22} className="shrink-0 text-action-text" />
        <span className="min-w-0 flex-1">
          <span id={labelId} className="block text-lead font-extrabold text-ink">
            {label}
          </span>
          <span id={descId} className="block text-body text-ink-soft">
            {description}
          </span>
        </span>
        <Icon icon={ChevronRight} className="shrink-0 text-action-text" />
      </button>
    </li>
  )
}

export default function AddContractSheet({ bucketId, onClose }: Props) {
  const scope = useBucketScope()
  const navigate = useNavigate()
  const [typing, setTyping] = useState(false)
  const target = bucketId ?? (scope.bucketId === 'all' ? scope.buckets[0]?.id : scope.bucketId)

  if (typing && target) {
    return <ContractSheet bucketId={target} kind="subscription" onClose={onClose} onSaved={onClose} />
  }

  const goImport = (tab: 'document' | 'csv') => {
    onClose()
    navigate(`/import?tab=${tab}`)
  }

  return (
    <Sheet title="Add contract" onClose={onClose}>
      {target ? (
        <ul className="-mx-3 divide-y divide-hairline">
          <Choice
            icon={PencilLine}
            label="Type it in"
            description="Name, company, amount. Takes a minute."
            onClick={() => setTyping(true)}
          />
          <Choice
            icon={FileText}
            label="From a document"
            description="Upload a letter or invoice and check what was read from it."
            onClick={() => goImport('document')}
          />
          <Choice
            icon={FileSpreadsheet}
            label="From a CSV"
            description="Bring in many contracts from a spreadsheet."
            onClick={() => goImport('csv')}
          />
        </ul>
      ) : (
        <Notice variant="info">Create a bucket first, then add your contracts to it.</Notice>
      )}
    </Sheet>
  )
}
