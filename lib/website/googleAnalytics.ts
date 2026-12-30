import { createSign } from 'node:crypto'

// Read-only client for the Google Analytics Data API, used with a service
// account that has the Viewer role on the shop's property and nothing else.

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const API = 'https://analyticsdata.googleapis.com/v1beta'
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'

export type GoogleConfig = { propertyId: string; clientEmail: string; privateKey: string }

export class GoogleAnalyticsError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message)
  }
}

// Null until both settings are filled in. The key is the whole JSON file Google
// gives, and never appears in an error message.
export function googleConfig(env: Record<string, string | undefined> = process.env): GoogleConfig | null {
  const propertyId = env.GA4_PROPERTY_ID?.trim()
  const key = env.GA4_SERVICE_ACCOUNT_KEY?.trim()
  if (!propertyId || !key) return null
  if (!/^\d+$/.test(propertyId)) throw new GoogleAnalyticsError('GA4_PROPERTY_ID should be the number from Property details, not the G- code.')
  let parsed: { client_email?: unknown; private_key?: unknown } | null = null
  try {
    parsed = JSON.parse(key)
  } catch {
    // Reported below without the parser's message, which quotes part of the key.
  }
  if (typeof parsed?.client_email !== 'string' || typeof parsed.private_key !== 'string') {
    throw new GoogleAnalyticsError('GA4_SERVICE_ACCOUNT_KEY should be everything in the JSON key file, from the first { to the last }.')
  }
  return { propertyId, clientEmail: parsed.client_email, privateKey: parsed.private_key }
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

export function signedAssertion(config: GoogleConfig, now: Date): string {
  const issuedAt = Math.floor(now.getTime() / 1000)
  const body = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: config.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: issuedAt, exp: issuedAt + 3600 })}`
  try {
    return `${body}.${createSign('RSA-SHA256').update(body).sign(config.privateKey, 'base64url')}`
  } catch {
    throw new GoogleAnalyticsError('The private key in GA4_SERVICE_ACCOUNT_KEY is damaged. Paste the JSON key file again.')
  }
}

async function accessToken(config: GoogleConfig): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedAssertion(config, new Date()) }),
    cache: 'no-store',
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string }
  if (!res.ok || !body.access_token) {
    throw new GoogleAnalyticsError(`Google did not accept the service account key: ${body.error_description ?? `request failed (${res.status})`}`, res.status)
  }
  return body.access_token
}

type FieldFilter = { filter: { fieldName: string; inListFilter: { values: string[] } } }
type Filter = FieldFilter | { andGroup: { expressions: FieldFilter[] } }

export type ReportRequest = {
  dateRanges: { startDate: string; endDate: string }[]
  dimensions?: { name: string }[]
  metrics: { name: string }[]
  dimensionFilter?: Filter
  limit?: string
}

// Each row as named values. Google sends every number as text.
export type ReportRow = Record<string, string>
export type Report = { rows: ReportRow[]; timeZone: string | null; thresholded: boolean }

type RawReport = {
  dimensionHeaders?: { name: string }[]
  metricHeaders?: { name: string }[]
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[]
  metadata?: { timeZone?: string; subjectToThresholding?: boolean }
}

export function readReport(raw: RawReport): Report {
  return {
    rows: (raw.rows ?? []).map((row) => ({
      ...Object.fromEntries((raw.dimensionHeaders ?? []).map((header, i) => [header.name, row.dimensionValues?.[i]?.value ?? ''])),
      ...Object.fromEntries((raw.metricHeaders ?? []).map((header, i) => [header.name, row.metricValues?.[i]?.value ?? '0'])),
    })),
    timeZone: raw.metadata?.timeZone ?? null,
    thresholded: raw.metadata?.subjectToThresholding === true,
  }
}

// Google's limit for one request.
const REPORTS_PER_REQUEST = 5

// Every report, in the order asked.
export async function runReports(config: GoogleConfig, requests: ReportRequest[]): Promise<Report[]> {
  const token = await accessToken(config)
  const batches: ReportRequest[][] = []
  for (let i = 0; i < requests.length; i += REPORTS_PER_REQUEST) batches.push(requests.slice(i, i + REPORTS_PER_REQUEST))
  return (await Promise.all(batches.map((batch) => runBatch(config, token, batch)))).flat()
}

async function runBatch(config: GoogleConfig, token: string, requests: ReportRequest[]): Promise<Report[]> {
  const res = await fetch(`${API}/properties/${config.propertyId}:batchRunReports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests }),
    cache: 'no-store',
  })
  const body = (await res.json().catch(() => ({}))) as { reports?: RawReport[]; error?: { message?: string } }
  if (!res.ok) throw new GoogleAnalyticsError(body.error?.message ?? `request failed (${res.status})`, res.status)
  if (body.reports?.length !== requests.length) throw new GoogleAnalyticsError('Google Analytics sent an incomplete answer.')
  return body.reports.map(readReport)
}
