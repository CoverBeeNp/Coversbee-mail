// The rules behind a page's figures, said the same way everywhere. Pass numbers
// from the code or the database, so the words can't drift from the sums.
export function PageNotes({ notes }: { notes: React.ReactNode[] }) {
  return (
    <section className="card print:hidden">
      <h2 className="font-semibold text-ink">How these figures are worked out</h2>
      <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 text-sm text-muted">
        {notes.map((note, i) => <li key={i}>{note}</li>)}
      </ul>
    </section>
  )
}
