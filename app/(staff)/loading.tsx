// Shown straight away while a page's data loads, so a click never looks ignored.
// The sidebar stays usable around it.
export default function Loading() {
  return (
    <div className="page" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="animate-pulse space-y-6" aria-hidden="true">
        <div className="h-8 w-48 rounded-lg bg-line" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card h-24" />
          ))}
        </div>
        <div className="card h-72" />
      </div>
    </div>
  )
}
