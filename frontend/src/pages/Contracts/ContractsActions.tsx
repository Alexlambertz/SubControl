/** Header actions of the Contracts page: select mode, CSV export and import. */

import { useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { Download, ListChecks, MoreVertical, Upload } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { insurancesApi } from '../../api/insurances'
import { subscriptionsApi } from '../../api/subscriptions'
import Button from '../../components/Button'
import Icon from '../../components/Icon'
import IconButton from '../../components/IconButton'
import { AnchoredMenu, MenuItem, useIsWide } from '../../components/ProfileMenu'
import Sheet from '../../components/Sheet'
import type { Bucket } from '../../types'
import { errorMessage } from './model'
import { useContracts } from './useContracts'

interface Props {
  selecting: boolean
  onToggleSelect: () => void
  onError: (text: string) => void
}

export default function ContractsActions({ selecting, onToggleSelect, onError }: Props) {
  const [params] = useSearchParams()
  const { scopedBuckets, contracts } = useContracts()
  const kind = params.get('kind')
  const wide = useIsWide()
  const [sheetOpen, setSheetOpen] = useState(false)

  const exportBucket = async (bucket: Bucket) => {
    const has = (k: string) => contracts.some((c) => c.bucketId === bucket.id && c.kind === k)
    const wantSubs = kind !== 'insurance' && (kind === 'subscription' || has('subscription') || !has('insurance'))
    const wantInsurances = kind !== 'subscription' && (kind === 'insurance' || has('insurance'))
    try {
      if (wantSubs) await subscriptionsApi.exportCsv(bucket.id, bucket.name)
      if (wantInsurances) await insurancesApi.exportCsv(bucket.id, bucket.name)
    } catch (e) {
      onError(`Could not export ${bucket.name}. ${errorMessage(e, 'Try again.')}`)
    }
  }

  const trigger = (props: ComponentProps<'button'>) => (
    <IconButton {...props} aria-label="More actions">
      <Icon icon={MoreVertical} />
    </IconButton>
  )

  const closeSheet = () => setSheetOpen(false)
  const items = (
    <>
      {/* Phones have no room for the header button. */}
      {wide ? null : (
        <MenuItem
          onSelect={() => {
            closeSheet()
            onToggleSelect()
          }}
          lead={<Icon icon={ListChecks} />}
        >
          {selecting ? 'Stop selecting' : 'Select contracts'}
        </MenuItem>
      )}
      {scopedBuckets.map((b) => (
        <MenuItem
          key={b.id}
          onSelect={() => {
            closeSheet()
            void exportBucket(b)
          }}
          lead={<Icon icon={Download} />}
        >
          {scopedBuckets.length === 1 ? 'Export CSV' : `Export CSV: ${b.name}`}
        </MenuItem>
      ))}
      <MenuItem to="/import?tab=csv" onSelect={closeSheet} lead={<Icon icon={Upload} />}>
        Import from CSV
      </MenuItem>
    </>
  )

  return (
    <>
      {wide ? (
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={selecting}
          onClick={onToggleSelect}
          className="max-lg:size-11 max-lg:px-0 aria-pressed:bg-action-soft! aria-pressed:text-action-text!"
        >
          <Icon icon={ListChecks} />
          <span className="max-lg:sr-only">Select</span>
        </Button>
      ) : null}
      {wide ? (
        <AnchoredMenu label="More actions" popoverClass="w-64" trigger={trigger}>
          {items}
        </AnchoredMenu>
      ) : (
        <>
          {trigger({ onClick: () => setSheetOpen(true), 'aria-haspopup': 'dialog', 'aria-expanded': sheetOpen })}
          {sheetOpen
            ? // Outside the sticky header, whose stacking context would put the bottom bar over the sheet.
              createPortal(
                <Sheet title="More actions" onClose={() => setSheetOpen(false)}>
                  {items}
                </Sheet>,
                document.body,
              )
            : null}
        </>
      )}
    </>
  )
}
