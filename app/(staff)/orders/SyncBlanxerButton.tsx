'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

// Lives in the sidebar, so it serves every page. Server-rendered pages update
// through router.refresh(); the orders list loads in the browser, so it listens
// for this event instead.
export const ORDERS_SYNCED_EVENT = 'coversbee:orders-synced'

// Keeps the data matching Blanxer while anyone has the app open. Syncing is
// cheap when nothing has changed. The time is shared across tabs and pages.
const AUTO_SYNC_MS = 15 * 60 * 1000
const LAST_AUTO_SYNC_KEY = 'coversbee:last-auto-sync'

async function syncMetaAds(): Promise<string[]> {
  try {
    const res = await fetch('/api/meta/sync-ads', { method: 'POST' })
    const body = await res.json()
    if (!res.ok || !body.ok) return ['ads sync failed']
    if (body.status !== 'synced') return []
    const parts = [`${body.rows} ad rows`]
    if (body.remainingMonths) parts.push(`${body.remainingMonths} ad months still to read`)
    if (body.errors?.length) parts.push(`${body.errors.length} ad errors`)
    return parts
  } catch {
    return ['ads sync failed']
  }
}

export function SyncBlanxerButton() {
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  const running = useRef(false)
  const adsRunning = useRef(false)

  // Meta ad figures can take another 20 seconds, so they load behind the page
  // after the orders are in. The route skips when they are under 6 hours old or
  // Meta isn't set up, and then nothing is shown.
  const syncAdsBehind = useCallback(async () => {
    if (adsRunning.current) return
    adsRunning.current = true
    const ads = await syncMetaAds()
    adsRunning.current = false
    if (ads.length === 0) return
    setResult((current) => [current, ...ads].filter(Boolean).join(', '))
    router.refresh()
  }, [router])

  const sync = useCallback(async () => {
    if (running.current) return
    running.current = true
    setSyncing(true)
    setResult(null)
    try {
      const res = await fetch('/api/blanxer/sync-orders', { method: 'POST' })
      const body = await res.json()
      if (!res.ok || !body.ok) {
        setResult(body.error ?? 'Sync failed')
      } else {
        const parts = [`${body.imported} new`, `${body.updated} updated`]
        if (body.remaining) parts.push(`${body.remaining} still to do`)
        if (body.rawRemaining) parts.push(`${body.rawRemaining} full copies still to save`)
        if (body.errors?.length) parts.push(`${body.errors.length} failed`)
        setResult(parts.join(', '))
        window.dispatchEvent(new Event(ORDERS_SYNCED_EVENT))
        router.refresh()
        void syncAdsBehind()
      }
    } catch {
      setResult('Sync failed')
    }
    running.current = false
    setSyncing(false)
  }, [router, syncAdsBehind])

  useEffect(() => {
    function syncIfDue() {
      const last = Number(window.localStorage.getItem(LAST_AUTO_SYNC_KEY) ?? 0)
      if (Date.now() - last < AUTO_SYNC_MS) return
      window.localStorage.setItem(LAST_AUTO_SYNC_KEY, String(Date.now()))
      void sync()
    }
    syncIfDue()
    const timer = window.setInterval(syncIfDue, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [sync])

  return (
    <div className="grid gap-1">
      <button
        onClick={sync}
        disabled={syncing}
        className="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-60 md:w-full"
      >
        <svg aria-hidden viewBox="0 0 16 16" className={`size-4 ${syncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
          <path d="M13.5 2v3h-3" />
        </svg>
        {syncing ? 'Syncing…' : <span>Sync<span className="max-md:sr-only"> from Blanxer</span></span>}
      </button>
      <p role="status" className="px-1 text-xs leading-snug text-white/65 empty:hidden max-md:absolute max-md:inset-x-0 max-md:top-full max-md:bg-ink max-md:px-4 max-md:pb-2">{result}</p>
    </div>
  )
}
