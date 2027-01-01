'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { openFailures } from '@/lib/orders/failedEmails'
import { isEmailedStatus } from '@/lib/orders/orderEmails'
import { failureReason } from '@/lib/email/health'
import { COMEBACK_TEMPLATE } from '@/lib/customers/comebackText'
import { formatNepalTime } from '@/lib/format'
import { ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/types'

type EmailLogRow = {
  id: string
  sent_at: string
  type: 'transactional' | 'marketing'
  template_used: string
  status: 'sent' | 'failed'
  error_message: string | null
  order_id: string | null
  customers: { name: string | null } | null
  orders: { blanxer_order_number: string | null } | null
}

const PAGE_SIZE = 200

export function EmailList() {
  const router = useRouter()
  const failedOnly = useSearchParams().get('show') === 'failed'
  const [loaded, setLoaded] = useState(false)
  const [rows, setRows] = useState<EmailLogRow[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [retryError, setRetryError] = useState<string | null>(null)

  async function load() {
    const supabase = createBrowserClient()
    const { data, error } = await supabase
      .from('email_log')
      .select('id, sent_at, type, template_used, status, error_message, order_id, customers(name), orders(blanxer_order_number)')
      .order('sent_at', { ascending: false })
      .limit(PAGE_SIZE)
    if (error) {
      setLoadError(error.message)
      return
    }
    setLoadError(null)
    setRows((data ?? []) as unknown as EmailLogRow[])
    setLoaded(true)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount, not a render-triggered sync
    load()
  }, [])

  async function retry(id: string) {
    setRetrying(id)
    setRetryError(null)
    const res = await fetch('/api/email-log/retry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailLogId: id }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      setRetryError(body?.error ?? 'Retry failed')
    }
    setRetrying(null)
    await load()
    // Today counts failed emails, so drop its kept copy.
    router.refresh()
  }

  const toFix = openFailures(rows.filter((row) => row.type === 'transactional'))
  const toFixIds = new Set(toFix.map((row) => row.id))
  const shown = failedOnly ? toFix : rows

  return (
    <section>
      <div className="segments mb-4" role="group" aria-label="Which emails to show">
        <Link replace href="/email-log" aria-current={!failedOnly} className={`segment ${failedOnly ? '' : 'segment-on'}`}>All emails</Link>
        <Link replace href="/email-log?show=failed" aria-current={failedOnly} className={`segment ${failedOnly ? 'segment-on' : ''}`}>
          To fix{loaded ? ` (${toFix.length})` : ''}
        </Link>
      </div>
      {loadError && <p role="alert" className="alert-error mb-4">{loadError}</p>}
      {retryError && <p role="alert" className="alert-error mb-4">{retryError}</p>}

      {shown.length > 0 ? (
        <div className="table-shell">
          <table>
            <thead>
              <tr>
                <th className="max-md:hidden">Sent</th>
                <th>Order</th>
                <th className="max-md:hidden">Customer</th>
                <th>Email</th>
                <th>Result</th>
                <th><span className="sr-only">Retry</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-ink-soft max-md:hidden">{formatNepalTime(r.sent_at)}</td>
                  <td>{r.orders ? <Link className="text-link" href={`/orders/${r.order_id}`}>#{r.orders.blanxer_order_number}</Link> : '—'}</td>
                  <td className="text-ink-soft max-md:hidden">{r.customers?.name ?? '—'}</td>
                  <td className="text-ink-soft">{r.template_used === COMEBACK_TEMPLATE ? 'Come back' : r.template_used === 'eight_weeks' ? 'After 8 weeks' : r.type === 'marketing' ? `Campaign: ${r.template_used}` : (ORDER_STATUS_LABEL[r.template_used as OrderStatus] ?? r.template_used)}
                    <span className="mt-0.5 block text-xs text-muted md:hidden">{r.customers?.name}</span>
                    <span className="block text-xs text-muted md:hidden">{formatNepalTime(r.sent_at)}</span>
                  </td>
                  <td className="md:min-w-40">
                    <span className={r.status === 'sent' ? 'badge-success' : 'badge-danger'}>{r.status === 'sent' ? 'Sent' : 'Failed'}</span>
                    {r.status === 'failed' && (
                      <span className="mt-1 block text-xs text-muted">
                        {failureReason(r.error_message)}{r.type === 'transactional' && isEmailedStatus(r.template_used) && !toFixIds.has(r.id) && '. Sent or tried again since'}
                      </span>
                    )}
                  </td>
                  <td>
                    {toFixIds.has(r.id) && (
                      <button disabled={retrying === r.id} onClick={() => retry(r.id)} className="btn-outline">
                        {retrying === r.id ? 'Retrying…' : 'Retry'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card text-center">
          {!loaded ? (
            <p role="status" className="text-ink-soft">{loadError ? 'The emails couldn’t be loaded.' : 'Loading emails…'}</p>
          ) : failedOnly ? (
            <p className="text-ink-soft">Every email has gone out. Nothing to fix.</p>
          ) : (
            <>
              <p className="text-ink-soft">No emails sent yet.</p>
              <p className="mt-1 text-sm text-muted">Emails sent from an order show up here.</p>
            </>
          )}
        </div>
      )}
      {rows.length === PAGE_SIZE && <p className="mt-3 text-sm text-muted">The latest {PAGE_SIZE} emails.</p>}
    </section>
  )
}
