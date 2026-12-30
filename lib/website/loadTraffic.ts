import { unstable_cache } from 'next/cache'
import { googleConfig, runReports } from './googleAnalytics'
import { readTraffic, trafficRequests, type Range, type Traffic } from './traffic'

// Google updates its figures a few times a day and limits how often they can be
// read, so each range is kept for an hour. A failed read isn't kept.
export const TRAFFIC_MAX_AGE_MINUTES = 60

const read = unstable_cache(
  async (propertyId: string, start: string, end: string): Promise<Traffic> => {
    const config = googleConfig()
    if (!config || config.propertyId !== propertyId) throw new Error('Google Analytics is not connected.')
    const requests = Object.entries(trafficRequests({ start, end }))
    const reports = await runReports(config, requests.map(([, request]) => request))
    return readTraffic(Object.fromEntries(requests.map(([name], i) => [name, reports[i]])))
  },
  // Change this when Traffic changes: saved copies outlive a deployment.
  ['website-traffic', 'v2'],
  { revalidate: TRAFFIC_MAX_AGE_MINUTES * 60 }
)

// Null when the app has no Analytics settings. Call only after requireUser().
export async function loadTraffic(range: Range): Promise<Traffic | null> {
  const config = googleConfig()
  return config ? read(config.propertyId, range.start, range.end) : null
}
