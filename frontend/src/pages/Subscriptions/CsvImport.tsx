/**
 * CSV import / export modal.
 *
 * Choosing a file stages it and shows a preview (row count and names that
 * already exist in the bucket). Importing keeps the modal open with the
 * result, including every failed row, until the user closes it.
 */

import { useState } from 'react'
import { Download, FileDown, CheckCircle, AlertCircle } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import type { ImportResult } from '../../types'
import Modal from '../../components/Modal'
import FileDropZone from '../../components/FileDropZone'

interface Props {
  bucketId: string
  bucketName: string
  /** Names of subscriptions already in the bucket, used for the duplicate preview. */
  existingNames: string[]
  onClose: () => void
  /** Called after rows were imported so the list can refresh. The modal stays open. */
  onImported: () => void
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
  duplicates: number
  hasNameColumn: boolean
}

async function buildPreview(file: File, existingNames: string[]): Promise<Preview> {
  const [header = [], ...data] = parseCsv(await file.text())
  const nameIndex = header.findIndex((h) => h.trim().toLowerCase() === 'name')
  if (nameIndex < 0) return { file, dataRows: data.length, duplicates: 0, hasNameColumn: false }
  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()))
  const duplicates = data.filter((r) =>
    existing.has((r[nameIndex] ?? '').trim().toLowerCase()),
  ).length
  return { file, dataRows: data.length, duplicates, hasNameColumn: true }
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

export default function CsvImport({
  bucketId,
  bucketName,
  existingNames,
  onClose,
  onImported,
}: Props) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [fileError, setFileError] = useState('')
  const [exporting, setExporting] = useState(false)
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
      setPreview(await buildPreview(file, existingNames))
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
      if (res.imported > 0) onImported()
    } catch (e: unknown) {
      setImportError(e instanceof Error ? e.message : 'Import failed. Try again.')
    } finally {
      setImporting(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    setExportError('')
    try {
      await subscriptionsApi.exportCsv(bucketId, bucketName)
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const handleTemplate = () => {
    downloadBlob(new Blob([`${TEMPLATE_HEADER}\n`], { type: 'text/csv' }), 'subscriptions_template.csv')
  }

  const failedCount = result?.failed.length ?? 0

  return (
    <Modal
      title="Import / Export"
      onClose={onClose}
      dirty={preview !== null}
      busy={importing}
      widthClass="max-w-lg"
    >
      <div className="px-6 pb-6 pt-2">
        {/* ── Import section ────────────────────────────────────────────────── */}
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Import</p>

        {preview ? (
          <div className="rounded-xl border border-gray-200 p-4 space-y-3">
            <p className="text-sm text-gray-800 font-medium break-all">{preview.file.name}</p>
            <p className="text-sm text-gray-700">
              {preview.hasNameColumn
                ? `${preview.dataRows} row${preview.dataRows === 1 ? '' : 's'} found${
                    preview.duplicates > 0
                      ? `, ${preview.duplicates} with a name that already exists in this bucket`
                      : ''
                  }.`
                : `${preview.dataRows} row${preview.dataRows === 1 ? '' : 's'} found, but no "name" column. Rows without a name will fail.`}
            </p>
            {importError && (
              <p role="alert" className="text-sm text-red-700">
                {importError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreview(null)}
                disabled={importing}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Choose another file
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing}
                className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {importing ? 'Importing…' : `Import ${preview.dataRows} row${preview.dataRows === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        ) : (
          <FileDropZone
            onFiles={(files) => {
              const [file] = files
              if (file) void handleFile(file)
            }}
            accept=".csv,text/csv"
            disabled={importing}
            ariaLabel="Choose a CSV file to import"
            label="Drop a CSV file here, or choose a file"
            hint={
              <>
                Columns: name, provider, recurring_interval, recurring_date, end_date, amount,
                currency, category
              </>
            }
          />
        )}

        {fileError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {fileError}
          </p>
        )}

        {importing && (
          <p role="status" className="mt-3 text-sm text-gray-600 text-center">
            Importing…
          </p>
        )}

        {!preview && (
          <button
            type="button"
            onClick={handleTemplate}
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-blue-700 hover:underline"
          >
            <FileDown size={14} aria-hidden="true" />
            Download a template
          </button>
        )}

        {result && (
          <div className="mt-4 space-y-3" role="status">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle size={16} className="text-green-700 shrink-0" aria-hidden="true" />
              <span className="font-medium text-green-800">
                {result.imported} subscription{result.imported !== 1 ? 's' : ''} imported
                {failedCount > 0 ? `, ${failedCount} failed` : ''}
              </span>
            </div>
            {failedCount > 0 && (
              <div>
                <div className="flex items-center gap-2 text-sm mb-2">
                  <AlertCircle size={16} className="text-red-700 shrink-0" aria-hidden="true" />
                  <span className="font-medium text-red-800">
                    {failedCount} row{failedCount !== 1 ? 's' : ''} not imported
                  </span>
                </div>
                <ul className="max-h-48 overflow-y-auto border border-red-100 rounded-lg divide-y divide-red-50 text-xs">
                  {result.failed.map(({ row, error: e }) => (
                    <li key={row} className="px-3 py-2 flex gap-3">
                      <span className="text-gray-600 shrink-0">Data row {row + 1}</span>
                      <span className="text-red-800">{e}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-gray-500 mt-1.5">
                  Row numbers count data rows, not the header line. Fix these rows and import the file again.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ── Export section ────────────────────────────────────────────────── */}
        <div className="mt-5 pt-4 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Export</p>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-2 w-full justify-center px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition"
          >
            <Download size={16} className="text-gray-500" aria-hidden="true" />
            {exporting ? 'Preparing download…' : 'Download CSV'}
          </button>
          {exportError && (
            <p role="alert" className="mt-2 text-sm text-red-700 text-center">
              {exportError}
            </p>
          )}
          <p className="text-xs text-gray-500 mt-1.5 text-center">
            Exports all subscriptions in this bucket
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  )
}
