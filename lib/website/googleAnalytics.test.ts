import { createVerify, generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { googleConfig, readReport, runReports, signedAssertion } from './googleAnalytics'

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})
const key = JSON.stringify({ client_email: 'reader@example.iam.gserviceaccount.com', private_key: privateKey })
const config = { propertyId: '123', clientEmail: 'reader@example.iam.gserviceaccount.com', privateKey }
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status })

afterEach(() => vi.unstubAllGlobals())

describe('googleConfig', () => {
  it('is null until both settings are there', () => {
    expect(googleConfig({})).toBeNull()
    expect(googleConfig({ GA4_PROPERTY_ID: '123' })).toBeNull()
    expect(googleConfig({ GA4_PROPERTY_ID: '123', GA4_SERVICE_ACCOUNT_KEY: key })).toEqual(config)
  })

  it('refuses the G- code', () => {
    expect(() => googleConfig({ GA4_PROPERTY_ID: 'G-ABC', GA4_SERVICE_ACCOUNT_KEY: key })).toThrow('not the G- code')
  })

  it('never repeats any of a damaged key', () => {
    for (const bad of ['SECRETPART not json', '{"private_key":"SECRETPART"}', 'null']) {
      let message = ''
      try { googleConfig({ GA4_PROPERTY_ID: '123', GA4_SERVICE_ACCOUNT_KEY: bad }) } catch (error) { message = (error as Error).message }
      expect(message).toContain('GA4_SERVICE_ACCOUNT_KEY')
      expect(message).not.toContain('SECRETPART')
    }
  })
})

describe('signedAssertion', () => {
  it('asks for read-only access for one hour, signed with the key', () => {
    const [head, claims, signature] = signedAssertion(config, new Date('2026-12-27T00:00:00Z')).split('.')
    expect(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, signature, 'base64url')).toBe(true)
    const read = JSON.parse(Buffer.from(claims, 'base64url').toString())
    expect(read.scope).toBe('https://www.googleapis.com/auth/analytics.readonly')
    expect(read.exp - read.iat).toBe(3600)
  })
})

describe('runReports', () => {
  it('reads each report by column name', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply({ access_token: 'token' }))
      .mockResolvedValueOnce(reply({ reports: [{ dimensionHeaders: [{ name: 'date' }], metricHeaders: [{ name: 'sessions' }], rows: [{ dimensionValues: [{ value: '20261227' }], metricValues: [{ value: '4' }] }], metadata: { timeZone: 'Asia/Kathmandu', subjectToThresholding: true } }] }))
    vi.stubGlobal('fetch', fetchMock)
    const reports = await runReports(config, [{ dateRanges: [], metrics: [{ name: 'sessions' }] }])
    expect(reports).toEqual([{ rows: [{ date: '20261227', sessions: '4' }], timeZone: 'Asia/Kathmandu', thresholded: true }])
    expect(fetchMock.mock.calls[1][0]).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123:batchRunReports')
  })

  it('splits more than five reports into batches and keeps their order', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
      if (url.includes('oauth2')) return reply({ access_token: 'token' })
      const { requests } = JSON.parse(init.body) as { requests: { limit: string }[] }
      expect(requests.length).toBeLessThanOrEqual(5)
      return reply({ reports: requests.map((request) => ({ metricHeaders: [{ name: 'n' }], rows: [{ metricValues: [{ value: request.limit }] }] })) })
    }))
    const reports = await runReports(config, Array.from({ length: 7 }, (_, i) => ({ dateRanges: [], metrics: [], limit: String(i) })))
    expect(reports.map((report) => report.rows[0].n)).toEqual(['0', '1', '2', '3', '4', '5', '6'])
  })

  it("passes on Google's reason and status when it refuses", async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reply({ access_token: 'token' })).mockResolvedValueOnce(reply({ error: { message: 'No permission' } }, 403)))
    await expect(runReports(config, [{ dateRanges: [], metrics: [] }])).rejects.toMatchObject({ message: 'No permission', status: 403 })
  })

  it('reads a report with no rows', () => {
    expect(readReport({})).toEqual({ rows: [], timeZone: null, thresholded: false })
  })
})
