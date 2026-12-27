import Image from 'next/image'

// The page a month's report or statement is printed on.
export function ReportSheet({ kind, title, note, children }: { kind: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-surface print:rounded-none print:border-0">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-ink px-5 py-6 text-white md:px-10 md:py-8">
        <div>
          <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
          <p className="mt-1 text-sm text-white/80">{kind}</p>
        </div>
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="" width={40} height={40} />
          <p className="text-lg font-bold">CoversBee</p>
        </div>
      </header>
      <div className="px-5 py-6 md:px-10 md:py-8">{children}</div>
      <footer className="border-t border-line px-5 py-4 text-xs text-muted md:px-10">{note}</footer>
    </article>
  )
}

export type Figure = { label: string; value: string; note?: string | null; tone?: string }

// The month's headline figures, divided rather than boxed: they sit on the sheet.
export function Figures({ figures }: { figures: Figure[] }) {
  return (
    <div className="@container">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 @2xl:grid-cols-4">
        {figures.map((figure) => (
          <div key={figure.label} className="border-l-2 border-gold pl-3">
            <dt className="text-sm text-muted">{figure.label}</dt>
            <dd className={`mt-0.5 whitespace-nowrap text-xl font-bold tabular-nums ${figure.tone ?? 'text-ink'}`}>{figure.value}</dd>
            {figure.note && <dd className="text-xs text-muted">{figure.note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  )
}

export function ReportSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 break-inside-avoid">
      <h2 className="mb-3 text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}

export type NumberRow = { label: string; values: string[]; detail?: string; strong?: boolean; tone?: string }

// Figures in columns. The first column names the row.
export function NumberTable({ columns, rows }: { columns: string[]; rows: NumberRow[] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-ink text-muted">
          {columns.map((column, i) => <th key={column} scope="col" className={`py-1.5 font-medium ${i === 0 ? 'pr-3 text-left' : 'pl-3 text-right'}`}>{column}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} className={row.strong ? 'border-y border-line bg-paper font-semibold' : 'border-b border-line last:border-b-0'}>
            <th scope="row" className={`py-2 pr-3 text-left [overflow-wrap:anywhere] ${row.strong ? 'font-semibold text-ink' : 'font-normal text-ink-soft'}`}>
              {row.label}
              {row.detail && <span className="block text-xs font-normal text-muted">{row.detail}</span>}
            </th>
            {row.values.map((value, i) => <td key={i} className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${row.tone ?? 'text-ink'}`}>{value}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
