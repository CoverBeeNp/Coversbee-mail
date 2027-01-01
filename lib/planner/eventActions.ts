'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { MISSING_TABLE } from './loadEvents'

export type EventInput = { name: string; startsOn: string; endsOn: string; toConfirm: boolean; note: string }

const NAME_MAX = 80
const NOTE_MAX = 300

function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value
}

function problem(error: { code: string; message: string }): string {
  return MISSING_TABLE.includes(error.code) ? "Events can't be saved yet: the database is missing the events update." : `Couldn't save: ${error.message}`
}

// Adds an event, or changes the one with this id. Returns what went wrong, or null.
export async function saveEvent(id: string | null, input: EventInput): Promise<string | null> {
  await requireUser()
  const name = String(input?.name ?? '').trim()
  const note = String(input?.note ?? '').trim()
  if (!name || name.length > NAME_MAX) return `Enter a name of up to ${NAME_MAX} letters.`
  if (note.length > NOTE_MAX) return `Keep the note under ${NOTE_MAX} letters.`
  if (!isDay(input.startsOn) || !isDay(input.endsOn)) return 'Pick the first and last day.'
  if (input.endsOn < input.startsOn) return "The last day can't be before the first."
  const fields = { name, note: note || null, starts_on: input.startsOn, ends_on: input.endsOn, date_confirmed: !input.toConfirm }
  const table = createServiceClient().from('events')
  const { data, error } = id === null ? await table.insert({ ...fields, added_by_staff: true }).select('id') : await table.update(fields).eq('id', id).select('id')
  if (error) return problem(error)
  return data.length > 0 ? null : 'This event was removed. Reload the page.'
}

// A skipped event stays in the list of skipped ones and asks for no offer.
export async function setEventSkipped(id: string, skipped: boolean): Promise<string | null> {
  await requireUser()
  const { error } = await createServiceClient().from('events').update({ skipped: skipped === true }).eq('id', id)
  return error && problem(error)
}

export async function removeEvent(id: string): Promise<string | null> {
  await requireUser()
  const { error } = await createServiceClient().from('events').delete().eq('id', id)
  return error && problem(error)
}
