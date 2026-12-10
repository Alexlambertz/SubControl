import { useState, type ReactNode } from 'react'
import { Plus, Search, Settings } from 'lucide-react'
import Button from '../components/Button'
import IconButton from '../components/IconButton'
import Card from '../components/Card'
import { BucketChip, OwnerChip } from '../components/Chip'
import Field from '../components/Field'
import Notice from '../components/Notice'
import EmptyState from '../components/EmptyState'
import Skeleton from '../components/Skeleton'
import Money from '../components/Money'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import ConfirmDialog from '../components/ConfirmDialog'
import SegmentedControl from '../components/SegmentedControl'
import QueryError from '../components/QueryError'
import FileDropZone from '../components/FileDropZone'
import PageHeader from '../components/PageHeader'
import { useTheme, type Theme } from '../state/theme'

const BUCKET_NAMES = ['Household', 'Business', 'Garden club', 'Car', 'Holidays', 'Kids', 'Archive', 'Pets']
const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card as="section" aria-label={title} className="space-y-4">
      <h2 className="text-lead font-extrabold text-ink">{title}</h2>
      {children}
    </Card>
  )
}

function SummaryMock() {
  const total = 412.3
  const usual = 287
  const pct = (usual / total) * 100
  return (
    <div>
      <p className="text-headline font-extrabold text-ink">You’ll pay</p>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <Money amount={total} size="total" className="text-ink" />
        <span className="text-lead font-extrabold text-ink">in December</span>
      </p>
      <p className="mt-2 text-lead text-ink-soft">That’s 125,30 € more than usual.</p>
      <div
        role="img"
        aria-label="412,30 euros this month, of which 287,00 euros is usual and 125,30 euros is yearly and one-off"
        className="relative mt-9 flex h-3 overflow-visible rounded-full bg-track"
      >
        <div className="rounded-l-full bg-ink" style={{ width: `${pct}%` }} />
        <div className="flex-1 rounded-r-full bg-track-ontop" />
        <span className="absolute -top-1.5 h-6 w-0.5 bg-ink" style={{ left: `calc(${pct}% - 1px)` }} />
        <span className="absolute -top-7 -translate-x-1/2 text-caption font-bold text-ink-soft" style={{ left: `${pct}%` }}>
          usual
        </span>
      </div>
      <div className="mt-3 flex justify-between gap-4 text-caption text-ink-soft">
        <span>
          Usual <Money amount={usual} className="font-bold text-ink" />
        </span>
        <span>
          Extra this month <Money amount={total - usual} className="font-bold text-ink" />
        </span>
      </div>
    </div>
  )
}

export default function DesignGallery() {
  const { theme, setTheme, resolved } = useTheme()
  const [segment, setSegment] = useState('all')
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [name, setName] = useState('')

  return (
    <div className="mx-auto max-w-[760px] px-4 pb-16 md:px-0">
      <PageHeader title="Design gallery" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl label="Theme" value={theme} options={THEME_OPTIONS} onChange={setTheme} />
        <p className="text-body text-ink-soft">Resolved theme: {resolved}</p>
      </div>
      <div className="space-y-3 md:space-y-5">
        <Section title="Month summary">
          <SummaryMock />
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap gap-3">
            <Button>
              <Icon icon={Plus} /> Add contract
            </Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="ghost">See all 8</Button>
            <Button variant="danger">Delete Netflix</Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="sm">Save</Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
          </div>
          <Button fullWidth>Full width</Button>
          <div className="flex gap-3">
            <IconButton aria-label="Search">
              <Icon icon={Search} />
            </IconButton>
            <IconButton aria-label="Settings" variant="secondary">
              <Icon icon={Settings} />
            </IconButton>
          </div>
        </Section>

        <Section title="Fields">
          <Field label="Name" placeholder="e.g. Netflix Premium" value={name} onChange={(e) => setName(e.target.value)} helper="The name you will recognise." />
          <Field label="Amount" inputMode="decimal" defaultValue="abc" error="Enter an amount like 9,99." />
          <Field as="select" label="How often" defaultValue="monthly">
            <option value="monthly">Every month</option>
            <option value="yearly">Every year</option>
          </Field>
          <Field as="textarea" label="Notes" placeholder="Anything worth remembering" />
          <Field label="Disabled" disabled defaultValue="Locked" />
        </Section>

        <Section title="Chips: eight bucket colours">
          <div className="flex flex-wrap gap-2">
            {BUCKET_NAMES.map((n, i) => (
              <BucketChip key={n} name={n} color={i + 1} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <OwnerChip name="Lea" color={2} />
            <OwnerChip name="Alex" color={1} />
            <OwnerChip name="Both" />
          </div>
        </Section>

        <Section title="Notices">
          <Notice>Contracts stay in the bucket you add them to.</Notice>
          <Notice variant="success">Added Netflix. Next charge Dec 3.</Notice>
          <Notice variant="warning" title="Possible duplicate">
            Netflix appears twice in Household.
          </Notice>
          <Notice variant="danger">Couldn’t save this contract. Check the amount and try again.</Notice>
          <QueryError what="contracts" onRetry={() => undefined} />
        </Section>

        <Section title="Loading and empty">
          <div className="space-y-3" role="status">
            <span className="sr-only">Loading…</span>
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
          <EmptyState action={<Button>Add contract</Button>}>
            No contracts in Household yet. Add your first one.
          </EmptyState>
        </Section>

        <Section title="Money">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <Money amount={12.99} size="body" className="text-ink" />
            <Money amount={44.95} size="lead" className="text-ink" />
            <Money amount={1412.3} size="total" className="text-ink" />
            <Money amount={19.5} currency="USD" className="text-ink-soft" />
          </div>
        </Section>

        <Section title="Segmented control, file drop, dialogs">
          <SegmentedControl
            label="Kind"
            value={segment}
            onChange={setSegment}
            options={[
              { value: 'all', label: 'All' },
              { value: 'subscriptions', label: 'Subscriptions' },
              { value: 'insurance', label: 'Insurance' },
            ]}
          />
          <FileDropZone
            ariaLabel="CSV file"
            label="Drop a CSV file or choose one"
            hint="CSV up to 2 MB"
            onFiles={() => undefined}
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setSheet(true)}>
              Open sheet
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(true)}>
              Open confirm
            </Button>
          </div>
        </Section>
      </div>

      {sheet ? (
        <Sheet title="Add contract" onClose={() => setSheet(false)}>
          <div className="space-y-4">
            <Field label="Name" placeholder="e.g. Netflix Premium" />
            <Field label="Amount" inputMode="decimal" placeholder="9,99" />
            <Button fullWidth onClick={() => setSheet(false)}>
              Save
            </Button>
          </div>
        </Sheet>
      ) : null}
      {confirm ? (
        <ConfirmDialog
          title="Delete Netflix?"
          message="This removes the contract and its history. You can’t undo this."
          confirmLabel="Delete Netflix"
          onCancel={() => setConfirm(false)}
          onConfirm={() => setConfirm(false)}
        />
      ) : null}
    </div>
  )
}
