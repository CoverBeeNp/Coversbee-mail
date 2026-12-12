import { timingSafeEqual } from 'node:crypto'

// Scheduled jobs (.github/workflows/sync.yml) have no staff session, so the
// /api/cron routes accept them by a shared secret instead:
// `Authorization: Bearer <CRON_SECRET>`. With CRON_SECRET unset, nothing is
// accepted. The comparison takes the same time whatever the guess.
export function isCronRequest(request: Request, secret = process.env.CRON_SECRET): boolean {
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(header)
  return given.length === expected.length && timingSafeEqual(given, expected)
}
