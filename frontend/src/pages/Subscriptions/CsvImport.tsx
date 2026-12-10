/**
 * CSV import and per-bucket export, shown inline (no modal).
 *
 * Choosing a file stages it and shows a preview (row count and names that
 * already exist in the bucket). Importing leaves the result on screen with
 * every row that was not imported, until the user chooses another file.
 */

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Download, FileDown } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { insurancesApi } from '../../api/insurances'
import type { ImportResult } from '../../types'
import Button from '../../components/Button'
import Card from '../../components/Card'
import FileDropZone from '../../components/FileDropZone'
import Icon from '../../components/Icon'
import Notice from '../../components/Notice'

interface Props {
  bucketId: string
  bucketName: string
  /** Names already in the bucket, for the duplicate preview. Fetched when omitted. */
  existingNames?: string[]
  /** Called after rows were imported so lists can refresh. The panel stays open. */
  onImported?: () => void
}

const TEMPLATE_HEADER =
  'name,provider,recurring_interval,recurring_date,end_date,amount,currency,category'

/** RFC 4180-style parser: quoted fields, doubled quotes, CRLF or LF line endings. */
function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src.charAt(i)
    if (quoted) {
      if (ch === '"') {
        if (src.charAt(i + 1) === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src.charAt(i + 1) === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

interface Preview {
  file: File
  dataRows: number
  duplicateNames: string[]
  hasNameColumn: boolean
}

async function buildPreview(file: File, existingNames: string[]): Promise<Preview> {
  const [header = [], ...data] = parseCsv(await file.text())
  const nameIndex = header.findIndex((h) => h.trim().toLowerCase() === 'name')
  if (nameIndex < 0) return { file, dataRows: data.length, duplicateNames: [], hasNameColumn: false }
  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()))
  const duplicateNames = data
    .map((r) => (r[nameIndex] ?? '').trim())
    .filter((name) => existing.has(name.toLowerCase()))
  return { file, dataRows: data.length, duplicateNames, hasNameColumn: true }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const rows = (n: number) => `${n} row${n === 1 ? '' : 's'}`

export default function CsvImport({ bucketId, bucketName, existingNames, onImported }: Props) {
  const qc = useQueryClient()
  const existingQuery = useQuery({
    queryKey: ['subscriptions', bucketId],
    queryFn: () => subscriptionsApi.list(bucketId),
    enabled: existingNames === undefined,
  })
  const knownNames = existingNames ?? existingQuery.data?.map((s) => s.name) ?? []

  const [preview, setPreview] = useState<Preview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [fileError, setFileError] = useState('')
  const [exporting, setExporting] = useState<string | null>(null)
  const [exportError, setExportError] = useState('')

  const handleFile = async (file: File) => {
    const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv'
    setResult(null)
    setImportError('')
    setFileError('')
    if (!isCsv) {
      setPreview(null)
      setFileError('Please choose a .csv file.')
      return
    }
    try {
      setPreview(await buildPreview(file, knownNames))
    } catch {
      setPreview(null)
      setFileError('Could not read that file. Try again.')
    }
  }

  const handleImport = async () => {
    if (!preview || importing) return
    setImporting(true)
    setImportError('')
    try {
      const res = await subscriptionsApi.importCsv(bucketId, preview.file)
      setResult(res)
      setPreview(null)
      if (res.imported > 0) {
        void qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
        onImported?.()
      }
    } catch (e: unknown) {
      setImportError(e instanceof Error ? e.message : 'Import failed. Try again.')
    } finally {
      setImporting(false)
    }
  }

  const handleExport = async (kind: 'subscriptions' | 'insurances') => {
    setExporting(kind)
    setExportError('')
    try {
      if (kind === 'subscriptions') await subscriptionsApi.exportCsv(bucketId, bucketName)
      else await insurancesApi.exportCsv(bucketId, bucketName)
    } catch (e: unknown) {
      setExportError(`Could not export ${kind} for ${bucketName}: ${e instanceof Error ? e.message : 'Export failed'}`)
    } finally {
      setExporting(null)
    }
  }

  const failed = result?.failed ?? []

  return (
    <div className="space-y-4">
      <p className="text-body text-ink-soft">
        Each row becomes a subscription in {bucketName || 'this bucket'}. Companies and categories are
        created when they are missing.
      </p>

      {preview ? (
        <Card className="space-y-4">
          <div className="min-w-0">
            <p className="break-all text-body font-bold text-ink">{preview.file.name}</p>
            <p className="text-body text-ink-soft">
              {preview.hasNameColumn
                ? `${rows(preview.dataRows)} found.`
                : `${rows(preview.dataRows)} found, but there is no “name” column. Rows without a name will not be imported.`}
              {preview.duplicateNames.length > 0 &&
                ` ${preview.duplicateNames.length} already ${preview.duplicateNames.length === 1 ? 'exists' : 'exist'} in this bucket: ${preview.duplicateNames.slice(0, 5).join(', ')}${preview.duplicateNames.length > 5 ? ' and more' : ''}.`}
            </p>
          </div>
          {importing && (
            <p role="status" className="text-caption text-ink-soft">
              Importing {rows(preview.dataRows)}. Large files can take a moment.
            </p>
          )}
          {importError && <Notice variant="danger">{importError}</Notice>}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" size="sm" onClick={() => setPreview(null)} disabled={importing}>
              Choose another file
            </Button>
            <Button
              size="sm"
              onClick={handleImport}
              loading={importing}
              disabled={preview.dataRows === 0}
            >
              {importing ? 'Importing…' : `Import ${rows(preview.dataRows)}`}
            </Button>
          </div>
          {preview.dataRows === 0 && (
            <p className="text-caption text-ink-soft text-right">This file has no data rows to import.</p>
          )}
        </Card>
      ) : (
        <FileDropZone
          onFiles={(files) => {
            const [file] = files
            if (file) void handleFile(file)
          }}
          accept=".csv,text/csv"
          disabled={importing}
          ariaLabel="Choose a CSV file to import"
          label={importing ? 'Importing…' : 'Drop a CSV file here, or choose a file'}
          hint="One contract per row. The template below has the column names to use."
        />
      )}

      {fileError && <Notice variant="danger">{fileError}</Notice>}

      {!preview && (
        <Button variant="ghost" size="sm" onClick={() => downloadBlob(new Blob([`${TEMPLATE_HEADER}\n`], { type: 'text/csv' }), 'subscriptions_template.csv')}>
          <Icon icon={FileDown} />
          Download a template
        </Button>
      )}

      {result && (
        <Card as="section" aria-label="Import result" className="space-y-3">
          <div role="status" className="space-y-1">
            <p className="flex items-center gap-2 text-body font-bold text-success">
              <Icon icon={CheckCircle2} className="shrink-0" />
              <span>
                <span className="num">{result.imported}</span> imported
              </span>
            </p>
          </div>
          {failed.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-body font-bold text-danger">
                <Icon icon={AlertCircle} className="shrink-0" />
                <span>
                  {failed.length} {failed.length === 1 ? 'row' : 'rows'} not imported
                </span>
              </p>
              <ul className="divide-y divide-hairline overflow-hidden rounded-field border border-hairline text-caption">
                {failed.map(({ row, error: e }) => (
                  <li key={row} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
                    <span className="shrink-0 font-bold text-ink">Data row {row + 1}</span>
                    <span className="break-words text-danger">{e}</span>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-ink-soft">
                Row numbers count data rows, not the header line. Fix these rows and choose the file again.
              </p>
            </div>
          )}
        </Card>
      )}

      <section aria-labelledby="csv-export-heading" className="space-y-3 border-t border-hairline pt-5">
        <h3 id="csv-export-heading" className="text-body font-bold text-ink">
          Export {bucketName || 'this bucket'}
        </h3>
        <div className="flex flex-wrap gap-3">
          {(['subscriptions', 'insurances'] as const).map((kind) => (
            <Button
              key={kind}
              variant="secondary"
              size="sm"
              onClick={() => void handleExport(kind)}
              disabled={exporting !== null}
              loading={exporting === kind}
              aria-label={`Download ${bucketName} ${kind} as CSV`}
            >
              {exporting !== kind && <Icon icon={Download} />}
              {exporting === kind ? 'Preparing…' : `Download ${kind}`}
            </Button>
          ))}
        </div>
        {exportError && <Notice variant="danger">{exportError}</Notice>}
      </section>
    </div>
  )
}
