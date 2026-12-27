import { nepalToday } from '@/lib/nepalTime'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/auth/requireStaff'
import { dailyMetricsCsv, loadDailyMetrics } from '@/lib/metrics/dailyMetrics'

// Every day's figures as a CSV download, for analysis outside the app.
export async function GET(request: NextRequest) {
  const user = await requireStaff(request)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const csv = dailyMetricsCsv(await loadDailyMetrics(createServiceClient()))
    const today = nepalToday(new Date())
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="coversbee-daily-${today}.csv"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
