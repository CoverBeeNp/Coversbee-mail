'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'

// Drawing every customer at once made this page slow, so more come on request.
const SHOWN_AT_FIRST = 50

type Customer = {
  id: string
  name: string
  phone: string | null
  email: string | null
  subscribed_to_marketing: boolean
}

type EditableFields = Pick<Customer, 'name' | 'phone' | 'email' | 'subscribed_to_marketing'>

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  // An order with no email links here with the customer already searched for.
  const [search, setSearch] = useState(useSearchParams().get('q') ?? '')
  const [limit, setLimit] = useState(SHOWN_AT_FIRST)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditableFields | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  async function load() {
    const supabase = createBrowserClient()
    try {
      const rows = await fetchAllRows<Customer>(
        supabase, 'customers', 'id, name, phone, email, subscribed_to_marketing', 'created_at'
      )
      setLoadError(null)
      setCustomers(rows.reverse())
      setLoaded(true)
    } catch (err) {
      setLoadError((err as Error).message)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount, not a render-triggered sync
    load()
  }, [])

  function startEdit(customer: Customer) {
    setEditingId(customer.id)
    setSaveError(null)
    setDraft({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      subscribed_to_marketing: customer.subscribed_to_marketing,
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft(null)
    setSaveError(null)
  }

  async function saveEdit(id: string) {
    if (!draft) return
    setSaving(true)
    setSaveError(null)
    const supabase = createBrowserClient()
    const { error } = await supabase.from('customers').update(draft).eq('id', id)
    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }
    setEditingId(null)
    setDraft(null)
    await load()
  }

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone ?? '').toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q)
    )
  })

  const visible = filtered.slice(0, limit)

  return (
    <div className="page">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Customers</h1>
          <p className="text-sm text-muted">{loaded ? `${filtered.length.toLocaleString()} ${search.trim() ? 'found' : 'customers'}. ` : ''}Edit one to correct a phone or email.</p>
        </div>
        <div className="flex w-full items-center gap-3 sm:w-auto">
          <input
            type="search"
            aria-label="Search customers"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLimit(SHOWN_AT_FIRST)
            }}
            placeholder="Name, phone or email"
            className="field-input w-64"
          />
          <Link href="/customers/new" className="btn-gold whitespace-nowrap">New customer</Link>
        </div>
      </div>

      {loadError && <p role="alert" className="alert-error mb-4">{loadError}</p>}

      {filtered.length > 0 ? (
        <div className="table-shell">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th className="max-md:hidden">Phone</th>
                <th className="max-md:hidden">Email</th>
                <th className="max-md:hidden">Marketing</th>
                <th><span className="sr-only">Edit</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const isEditing = editingId === c.id
                return (
                  <tr key={c.id}>
                    {isEditing && draft ? (
                      <td colSpan={5}>
                        <form
                          className="grid gap-3 py-1 sm:grid-cols-2 lg:grid-cols-3"
                          onSubmit={(e) => {
                            e.preventDefault()
                            void saveEdit(c.id)
                          }}
                        >
                          <label>
                            <span className="field-label">Name</span>
                            <input autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="field-input" />
                          </label>
                          <label>
                            <span className="field-label">Phone</span>
                            <input type="tel" value={draft.phone ?? ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value || null })} className="field-input" />
                          </label>
                          <label>
                            <span className="field-label">Email</span>
                            <input inputMode="email" value={draft.email ?? ''} onChange={(e) => setDraft({ ...draft, email: e.target.value || null })} className="field-input" />
                          </label>
                          <label className="flex items-center gap-2 text-sm text-ink-soft">
                            <input
                              type="checkbox"
                              className="size-4 accent-ink"
                              checked={draft.subscribed_to_marketing}
                              onChange={(e) => setDraft({ ...draft, subscribed_to_marketing: e.target.checked })}
                            />
                            Subscribed to marketing
                          </label>
                          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                            <button type="submit" disabled={saving} className="btn-gold">{saving ? 'Saving…' : 'Save'}</button>
                            <button type="button" disabled={saving} onClick={cancelEdit} className="btn-outline">Cancel</button>
                          </div>
                          {saveError && <p role="alert" className="text-sm text-negative sm:col-span-2 lg:col-span-3">{saveError}</p>}
                        </form>
                      </td>
                    ) : (
                      <>
                        <td className="font-medium text-ink">
                          {c.name}
                          {c.phone && <a href={`tel:${c.phone}`} className="text-link mt-0.5 block w-fit md:hidden">{c.phone}</a>}
                          {c.email && <span className="mt-0.5 block text-xs font-normal text-muted [overflow-wrap:anywhere] md:hidden">{c.email}</span>}
                        </td>
                        <td className="text-ink-soft max-md:hidden">{c.phone ?? '—'}</td>
                        <td className="text-ink-soft max-md:hidden">{c.email ?? '—'}</td>
                        <td className="max-md:hidden">
                          <span className={c.subscribed_to_marketing ? 'badge-success' : 'badge-neutral'}>
                            {c.subscribed_to_marketing ? 'Subscribed' : 'Unsubscribed'}
                          </span>
                        </td>
                        <td className="max-md:text-right">
                          <button onClick={() => startEdit(c)} className="btn-outline">Edit</button>
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filtered.length > limit && (
            <div className="border-t border-line p-3 text-center">
              <button type="button" className="btn-outline" onClick={() => setLimit((n) => n + SHOWN_AT_FIRST * 2)}>
                Show {Math.min(SHOWN_AT_FIRST * 2, filtered.length - limit)} more
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="card text-center">
          <p role="status" className="text-ink-soft">
            {!loaded ? (loadError ? 'The customers couldn’t be loaded.' : 'Loading customers…') : search ? 'No customers match your search.' : 'No customers yet. They’re added when orders sync from Blanxer.'}
          </p>
        </div>
      )}
    </div>
  )
}
