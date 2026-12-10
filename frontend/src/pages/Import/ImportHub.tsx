/**
 * Import hub. Lists the four ways to bring contracts in. Choosing one opens
 * it inline and records the choice in ?tab=document|insurances|csv|wallos;
 * the page's back action returns to the list.
 *
 * Adding a new importer: add an entry to OPTIONS and a branch in the view.
 */

import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { usePageChrome } from '../../state/pageChrome'
import Icon from '../../components/Icon'
import AiDocumentImportPanel from './AiDocumentImportPanel'
import CsvView from './CsvView'
import FindInsurancesPanel from './FindInsurancesPanel'
import WallosImport from './WallosImport'

type OptionId = 'document' | 'insurances' | 'csv' | 'wallos'

const OPTIONS: ReadonlyArray<{ id: OptionId; title: string; sentence: string }> = [
  {
    id: 'document',
    title: 'From a document',
    sentence: 'Upload a policy, invoice or screenshot and review what AI suggests.',
  },
  {
    id: 'insurances',
    title: 'Find insurances',
    sentence: 'Find subscriptions in a bucket that are really insurance policies.',
  },
  {
    id: 'csv',
    title: 'From a CSV',
    sentence: 'Import many contracts from a spreadsheet file, or export a bucket.',
  },
  {
    id: 'wallos',
    title: 'From Wallos',
    sentence: 'Bring in the subscriptions from your self-hosted Wallos instance.',
  },
]

function isOptionId(value: string | null): value is OptionId {
  return OPTIONS.some((o) => o.id === value)
}

function OptionList() {
  return (
    <div className="max-w-2xl space-y-5">
      <p className="text-body text-ink-soft">
        Bring contracts in from a file, a document or another app. Nothing is created until you confirm it.
      </p>
      <ul className="divide-y divide-hairline overflow-hidden rounded-card bg-surface shadow-card">
        {OPTIONS.map((option) => (
          <li key={option.id}>
            <Link
              to={`/import?tab=${option.id}`}
              className="flex min-h-16 items-center gap-4 px-5 py-4 transition-colors duration-(--duration-press) hover:bg-ground-deep focus-visible:bg-ground-deep"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-lead font-bold text-ink">{option.title}</span>
                <span className="block text-body text-ink-soft">{option.sentence}</span>
              </span>
              <Icon icon={ChevronRight} className="shrink-0 text-ink-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ImportHub() {
  const [params] = useSearchParams()
  const requested = params.get('tab')
  const option = isOptionId(requested) ? OPTIONS.find((o) => o.id === requested) : undefined

  usePageChrome(
    option
      ? { title: option.title, back: { label: 'Import', to: '/import' } }
      : { title: 'Import' },
    [option?.id],
  )

  if (!option) return <OptionList />

  return (
    <div id={`import-panel-${option.id}`}>
      {option.id === 'document' && <AiDocumentImportPanel />}
      {option.id === 'insurances' && <FindInsurancesPanel />}
      {option.id === 'csv' && <CsvView />}
      {option.id === 'wallos' && <WallosImport />}
    </div>
  )
}
