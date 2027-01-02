'use server'

import { randomUUID } from 'node:crypto'
import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { BILLS_BUCKET, deleteBillFiles } from './billStorage'
import { BILLS_PER_EXPENSE, BILL_MAX_BYTES, BILL_MAX_MB, BILL_TYPES, billProblem, type Bill } from './billFiles'

// Migration 0033 can reach the database after the app does.
const MISSING_TABLE = ['42P01', 'PGRST205']
const NOT_READY = "Bills can't be added yet: the database is missing the bills update."
const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/

export async function listBills(expenseId?: string): Promise<Bill[]> {
  await requireUser()
  const bills: Bill[] = []
  for (let from = 0; ; from += 1000) {
    let query = createServiceClient().from('expense_bills').select('id, expense_id, name, size_bytes, path')
    if (expenseId) query = query.eq('expense_id', expenseId)
    const { data, error } = await query.order('created_at').order('id').range(from, from + 999)
    if (error) {
      if (MISSING_TABLE.includes(error.code)) return []
      throw new Error(`Failed to load the bills: ${error.message}`)
    }
    bills.push(...data.map((row) => ({ id: row.id, expenseId: row.expense_id, name: row.name, sizeBytes: row.size_bytes, isPdf: row.path.endsWith('.pdf') })))
    if (data.length < 1000) return bills
  }
}

// A one-time place to upload one file to. The browser sends it straight to
// storage. replacing: one bill goes as this one comes, so a full expense is fine.
export async function startBill(expenseId: string, name: string, type: string, size: number, replacing = false): Promise<{ path: string; token: string } | { problem: string }> {
  await requireUser()
  const problem = billProblem(name, type, size)
  if (problem) return { problem }
  const supabase = createServiceClient()
  const [expense, existing] = await Promise.all([
    supabase.from('expenses').select('id').eq('id', expenseId).maybeSingle(),
    supabase.from('expense_bills').select('id', { count: 'exact', head: true }).eq('expense_id', expenseId),
  ])
  if (existing.error) return { problem: MISSING_TABLE.includes(existing.error.code) || !existing.error.code ? NOT_READY : `Couldn't add the bill: ${existing.error.message}` }
  if (expense.error || !expense.data) return { problem: 'This expense no longer exists.' }
  if ((existing.count ?? 0) >= BILLS_PER_EXPENSE + (replacing ? 1 : 0)) return { problem: `An expense can have up to ${BILLS_PER_EXPENSE} bills.` }

  const path = `${expense.data.id}/${randomUUID()}.${BILL_TYPES[type]}`
  if ((await supabase.storage.getBucket(BILLS_BUCKET)).error) {
    // The first bill ever makes the private bucket. Storage checks the limits too.
    const made = await supabase.storage.createBucket(BILLS_BUCKET, { public: false, fileSizeLimit: BILL_MAX_BYTES, allowedMimeTypes: Object.keys(BILL_TYPES) })
    if (made.error && !/already exists/i.test(made.error.message)) return { problem: `Couldn't add the bill: ${made.error.message}` }
  }
  const upload = await supabase.storage.from(BILLS_BUCKET).createSignedUploadUrl(path)
  return upload.error ? { problem: `Couldn't add the bill: ${upload.error.message}` } : { path, token: upload.data.token }
}

// Records an uploaded file, once storage has it. The bill it replaces goes only
// after that, so a failed upload loses nothing. Returns what went wrong, or null.
export async function finishBill(expenseId: string, path: string, name: string, replaces?: string): Promise<string | null> {
  await requireUser()
  if (typeof path !== 'string' || !PATH.test(path) || !path.startsWith(`${expenseId}/`)) return "Couldn't add the bill. Try again."
  const supabase = createServiceClient()
  const file = await supabase.storage.from(BILLS_BUCKET).info(path)
  if (file.error || !file.data.size) return "The file didn't arrive. Try again."
  // The browser said how big it was. This is what really arrived.
  if (file.data.size > BILL_MAX_BYTES) {
    await supabase.storage.from(BILLS_BUCKET).remove([path])
    return `That file is over ${BILL_MAX_MB} MB.`
  }
  const { error } = await supabase.from('expense_bills').insert({ expense_id: expenseId, path, name: String(name ?? '').trim().slice(0, 200) || 'Bill', size_bytes: file.data.size })
  if (!error) {
    if (!replaces) return null
    const old = await supabase.from('expense_bills').delete().eq('id', replaces).eq('expense_id', expenseId).select('path')
    if (old.error) return `The new bill is saved, but the old one couldn't be removed: ${old.error.message}`
    await deleteBillFiles(supabase, old.data.map((row) => row.path))
    return null
  }
  await supabase.storage.from(BILLS_BUCKET).remove([path])
  return `Couldn't add the bill: ${error.message}`
}

export async function removeBill(id: string): Promise<string | null> {
  await requireUser()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('expense_bills').delete().eq('id', id).select('path')
  if (error) return `Couldn't remove the bill: ${error.message}`
  await deleteBillFiles(supabase, data.map((row) => row.path))
  return null
}
