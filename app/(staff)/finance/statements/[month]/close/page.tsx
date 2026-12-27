import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { getMonthReport } from '@/lib/closing/closeMonth'
import { loadClosingStart } from '@/lib/closing/loadFacts'
import { listExpenseCategories } from '@/lib/expenses/categories'
import { nepalToday } from '@/lib/nepalTime'
import { formatMonthLong } from '@/lib/format'
import { CloseMonthForm } from './CloseMonthForm'

export const metadata: Metadata = { title: 'Close the month' }

export const dynamic = 'force-dynamic'

export default async function CloseMonthPage({ params }: { params: Promise<{ month: string }> }) {
  await requireUser()
  const { month } = await params
  const thisMonth = nepalToday(new Date()).slice(0, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > thisMonth) notFound()
  const [closed, start, categories] = await Promise.all([getMonthReport(month), loadClosingStart(createServiceClient(), month), listExpenseCategories()])
  if (closed) redirect(`/finance/statements/${month}`)

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Close {formatMonthLong(month)}</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">Check what is filled in, add what is missing, and the month&apos;s report writes itself. Sales, product cost and ad spend come from the app.</p>
      </div>
      <CloseMonthForm {...start} categories={categories.map(({ id, name }) => ({ id, name }))} ended={month < thisMonth} />
    </div>
  )
}
