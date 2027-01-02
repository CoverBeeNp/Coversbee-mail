import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { BILLS_BUCKET } from '@/lib/expenses/billStorage'
import { BILL_TYPES } from '@/lib/expenses/billFiles'
import { requireStaff } from '@/lib/auth/requireStaff'

const TYPE_OF = Object.fromEntries(Object.entries(BILL_TYPES).map(([type, ending]) => [ending, type]))

// Sends a bill's file to staff. It comes through the app, so the private storage
// never gives out a link and a preview can show it. Files are 2 MB at most.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireStaff(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('This bill no longer exists.', { status: 404 })
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('expense_bills').select('path, name').eq('id', id).maybeSingle()
  if (error) return new NextResponse("Couldn't open the bill. Try again.", { status: 502 })
  if (!data) return new NextResponse('This bill no longer exists.', { status: 404 })
  const type = TYPE_OF[data.path.split('.').pop() ?? '']
  const file = await supabase.storage.from(BILLS_BUCKET).download(data.path)
  if (file.error || !type) return new NextResponse("Couldn't open the bill. Try again.", { status: 502 })
  return new NextResponse(await file.data.arrayBuffer(), {
    headers: {
      // Ours, not the file's own word for it, and the browser mustn't guess.
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(data.name).replace(/['()*]/g, escape)}`,
      // A file never changes under its id, so a preview and the window share one.
      'Cache-Control': 'private, max-age=300',
    },
  })
}
