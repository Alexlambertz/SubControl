/**
 * Non-component helpers shared by the import panels: input styling, the
 * pre-selection rule, the bucket query, and the copy that states the rule.
 */

import { useQuery } from '@tanstack/react-query'
import { bucketsApi } from '../../api/buckets'
import type { AiConfidence } from '../../types'

export const INPUT_CLS =
  'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50'

export const PRESELECT_COPY = 'Pre-selected: high confidence only. Check every row before continuing.'

export function isPreselected(confidence: AiConfidence): boolean {
  return confidence === 'high'
}

export function useBuckets() {
  return useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })
}
