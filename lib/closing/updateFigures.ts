'use server'

import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Json } from '@/lib/database.types'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { buildStatement } from '@/lib/statements/buildStatement'
import { statementFromRow, type StatementRow } from '@/lib/statements/statementRow'
import type { MonthlyStatement } from '@/lib/statements/statements'
import { compareFigures, type FigureChange } from './compareFigures'
import { loadClosingStart } from './loadFacts'
import { readReport, rebuildReport, type MonthReport } from './monthReport'

// Migration 0032 can reach the database after the app does.
const MISSING = ['42P01', '42883', 'PGRST202', 'PGRST205']
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

// token stands for the figures shown, so only what staff saw is saved.
export type UpdatePreview = { changes: FigureChange[]; token: string } | { problem: string }
export type MonthVersion = { id: string; savedAt: string }

async function workOut(supabase: SupabaseClient, month: string) {
  const [saved, closed] = await Promise.all([
    supabase.from('monthly_statements').select('*').eq('month', month).maybeSingle(),
    supabase.from('month_reports').select('figures').eq('month', month).maybeSingle(),
  ])
  const error = saved.error ?? closed.error
  if (error) throw new Error(`Failed to load the month: ${error.message}`)
  if (!saved.data) return null
  const old = saved.data as StatementRow
  const report = closed.data ? readReport(closed.data.figures) : null
  const [statement, start] = await Promise.all([
    buildStatement(supabase, month, Number(old.closing_balance), Number(old.return_amount)),
    report ? loadClosingStart(supabase, month) : null,
  ])
  const figures = report && start ? rebuildReport(start.facts, report) : null
  return {
    statement,
    figures,
    changes: compareFigures({ statement: old, report }, { statement, report: figures }),
    token: createHash('sha256').update(JSON.stringify([statement, figures])).digest('hex'),
  }
}

// What would change, saving nothing.
export async function previewUpdate(month: string): Promise<UpdatePreview> {
  await requireUser()
  if (typeof month !== 'string' || !MONTH.test(month)) return { problem: 'Pick a month.' }
  const next = await workOut(createServiceClient(), month)
  return next ? { changes: next.changes, token: next.token } : { problem: 'This month has no statement to update.' }
}

// Returns what went wrong, or null.
export async function updateFigures(month: string, token: string): Promise<string | null> {
  await requireUser()
  if (typeof month !== 'string' || !MONTH.test(month)) return 'Pick a month.'
  const supabase = createServiceClient()
  const next = await workOut(supabase, month)
  if (!next) return 'This month has no statement to update.'
  if (next.token !== token) return 'The figures changed again just now. Check them once more.'
  const { error } = await supabase.rpc('update_month_figures', { p: { month, statement: next.statement, figures: next.figures } as unknown as Json })
  if (!error) return null
  return MISSING.includes(error.code) ? "Figures can't be updated yet: the database is missing this update." : `Couldn't update the figures, and nothing was changed: ${error.message}`
}

// Newest first.
export async function listVersions(month: string): Promise<MonthVersion[]> {
  await requireUser()
  const { data, error } = await createServiceClient().from('month_versions').select('id, saved_at').eq('month', month).order('replaced_at', { ascending: false })
  if (error) {
    if (MISSING.includes(error.code)) return []
    throw new Error(`Failed to load the earlier versions: ${error.message}`)
  }
  return data.map((row) => ({ id: row.id, savedAt: row.saved_at }))
}

export async function getVersion(month: string, id: string): Promise<{ statement: MonthlyStatement; report: MonthReport | null; savedAt: string } | null> {
  await requireUser()
  if (!/^[0-9a-f-]{36}$/.test(String(id))) return null
  const { data, error } = await createServiceClient().from('month_versions').select('statement, figures, saved_at').eq('month', month).eq('id', id).maybeSingle()
  if (error) {
    if (MISSING.includes(error.code)) return null
    throw new Error(`Failed to load the earlier version: ${error.message}`)
  }
  return data && { statement: statementFromRow(data.statement as unknown as StatementRow), report: data.figures ? readReport(data.figures) : null, savedAt: data.saved_at }
}
