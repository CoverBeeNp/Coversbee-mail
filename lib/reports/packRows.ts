import { gunzipSync, gzipSync } from 'node:zlib'

// Next.js refuses to save an entry over 2 MB, and these lists grow with every
// order. The rows repeat the same keys and names, so they compress well.
export function packRows<T>(rows: T[]): string {
  return gzipSync(JSON.stringify(rows)).toString('base64')
}

export function unpackRows<T>(packed: string): T[] {
  return JSON.parse(gunzipSync(Buffer.from(packed, 'base64')).toString('utf8')) as T[]
}
