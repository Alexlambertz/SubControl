import { setBucketScope } from '../../state/bucketScope'

/** Route loader: ?bucket= in the URL selects the scope when the user arrives. */
export function contractsLoader({ request }: { request: Request }) {
  const bucket = new URL(request.url).searchParams.get('bucket')
  if (bucket) setBucketScope(bucket)
  return null
}
