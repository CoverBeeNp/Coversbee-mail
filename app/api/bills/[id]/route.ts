import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { BILLS_BUCKET } from '@/lib/expenses/billStorage'
import { requireStaff } from '@/lib/auth/requireStaff'

// Long enough to open the file, too short to be worth passing on.
const LINK_SECONDS = 60

// Opens a bill. The files are private, so each opening gets its own short link.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireStaff(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('This bill no longer exists.', { status: 404 })
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('expense_bills').select('path').eq('id', id).maybeSingle()
  if (error) return new NextResponse("Couldn't open the bill. Try again.", { status: 502 })
  if (!data) return new NextResponse('This bill no longer exists.', { status: 404 })
  const link = await supabase.storage.from(BILLS_BUCKET).createSignedUrl(data.path, LINK_SECONDS)
  if (link.error) return new NextResponse("Couldn't open the bill. Try again.", { status: 502 })
  return NextResponse.redirect(link.data.signedUrl, { headers: { 'Cache-Control': 'no-store' } })
}
