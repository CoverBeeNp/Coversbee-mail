import { ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/types'

const STEPS: OrderStatus[] = ['received', 'dispatched', 'out_for_delivery', 'delivered']

// Where one order is, along the same line of cells as on Today.
export function OrderSteps({ status, blanxerStatus }: { status: OrderStatus; blanxerStatus: string | null }) {
  if (status === 'cancelled') {
    return <p className="alert-error">{blanxerStatus === 'Returned' ? 'This order was returned.' : 'This order was cancelled.'}</p>
  }
  const at = STEPS.indexOf(status)
  return (
    <ol className="isolate grid grid-cols-4">
      {STEPS.map((step, i) => (
        <li key={step} aria-current={i === at ? 'step' : undefined} className="relative flex flex-col items-center gap-2 text-center">
          {i > 0 && <span aria-hidden className={`absolute -z-10 right-1/2 top-[18px] h-0.5 w-full ${i <= at ? 'bg-ink' : 'bg-line'}`} />}
          <span aria-hidden className={`cell relative h-9 w-8 text-sm ${i < at ? 'cell-done' : i === at ? 'cell-on' : 'cell-off'}`}>{i + 1}</span>
          <span className={`text-xs sm:text-sm ${i === at ? 'font-semibold text-ink' : 'text-muted'}`}>{ORDER_STATUS_LABEL[step]}</span>
        </li>
      ))}
    </ol>
  )
}
