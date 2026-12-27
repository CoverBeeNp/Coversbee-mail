import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { BUSINESS_PAYER } from '@/lib/statements/paidBy'

// Ticked when the business pays a cost back, and to whom: whoever paid it
// unless someone else is picked. An empty value means whoever paid.
export function RepaidTo({ payer, people, owed, onOwed, value, onChange }: { payer: string; people: string[]; owed: boolean; onOwed: (owed: boolean) => void; value: string; onChange: (name: string) => void }) {
  const paid = people.find((name) => normalizeKey(name) === normalizeKey(payer)) ?? payer.trim()
  const names = [...new Set([paid, ...(value ? [value] : []), ...people])]
  return (
    <>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={owed} onChange={(e) => onOwed(e.target.checked)} />
        {BUSINESS_PAYER} pays this back
      </label>
      {owed && (
        <label className="block text-sm font-medium text-ink">
          Repaid to
          <select className="field-input mt-1 font-normal" value={value || paid} onChange={(e) => onChange(e.target.value === paid ? '' : e.target.value)}>
            {names.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
    </>
  )
}
