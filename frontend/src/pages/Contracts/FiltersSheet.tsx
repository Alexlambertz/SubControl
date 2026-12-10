import Button from '../../components/Button'
import Field from '../../components/Field'
import Sheet from '../../components/Sheet'
import { INTERVAL_LABELS } from '../../types'
import { ENDING_WINDOW_DAYS, plural, type Contract, type Filters } from './model'

export type SheetFilters = Pick<Filters, 'category' | 'owner' | 'interval' | 'endingSoon'>

interface Props {
  /** Option lists come from these, so a filter never offers a value with no match. */
  contracts: Contract[]
  value: SheetFilters
  resultCount: number
  onChange: (patch: Partial<SheetFilters>) => void
  onClose: () => void
}

function unique(values: (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))
}

export default function FiltersSheet({ contracts, value, resultCount, onChange, onClose }: Props) {
  const categories = unique([...contracts.map((c) => c.category), value.category])
  const owners = unique([...contracts.map((c) => c.owner), value.owner])
  const intervals = Object.entries(INTERVAL_LABELS).filter(
    ([key]) => key === value.interval || contracts.some((c) => c.interval === key),
  )
  const active = !!(value.category || value.owner || value.interval || value.endingSoon)

  return (
    <Sheet title="Filters" onClose={onClose}>
      <div className="space-y-4">
        <Field as="select" label="Category" value={value.category} onChange={(e) => onChange({ category: e.target.value })}>
          <option value="">Any category</option>
          {categories.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </Field>
        <Field as="select" label="Owner" value={value.owner} onChange={(e) => onChange({ owner: e.target.value })}>
          <option value="">Anyone</option>
          {owners.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </Field>
        <Field as="select" label="How often" value={value.interval} onChange={(e) => onChange({ interval: e.target.value })}>
          <option value="">Any</option>
          {intervals.map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-body font-bold text-ink">
          <input
            type="checkbox"
            checked={value.endingSoon}
            onChange={(e) => onChange({ endingSoon: e.target.checked })}
            className="size-5"
          />
          Ends within {ENDING_WINDOW_DAYS} days
        </label>
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {active ? (
          <Button
            variant="ghost"
            onClick={() => onChange({ category: '', owner: '', interval: '', endingSoon: false })}
          >
            Reset filters
          </Button>
        ) : null}
        <Button onClick={onClose}>Show {plural(resultCount, 'contract')}</Button>
      </div>
    </Sheet>
  )
}
