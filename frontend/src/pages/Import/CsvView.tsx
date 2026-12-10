/**
 * "From a CSV" option: picks the bucket (inline when the scope is "all"),
 * then hands over to the inline CSV import and per-bucket export.
 */

import CsvImport from '../Subscriptions/CsvImport'
import Notice from '../../components/Notice'
import { ImportBucketField } from './importShared'
import { useImportBucket } from './importHelpers'

export default function CsvView() {
  const bucket = useImportBucket()

  return (
    <div className="space-y-5">
      <ImportBucketField id="csv-bucket" bucket={bucket} />
      {bucket.bucketId ? (
        <CsvImport bucketId={bucket.bucketId} bucketName={bucket.name} />
      ) : (
        <Notice variant="info">Choose a bucket. The file will be imported into it.</Notice>
      )}
    </div>
  )
}
