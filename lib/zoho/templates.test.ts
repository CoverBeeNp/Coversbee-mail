import { describe, it, expect } from 'vitest'
import { renderComebackEmail, renderReceivedEmail, renderTransactionalEmail, escapeHtml } from './templates'

describe('renderTransactionalEmail', () => {
  it('renders a subject and HTML body referencing the order number, customer, items, and total for "cancelled"', () => {
    const { subject, html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1747', items: [{ name: 'SIlicon', variant: 'Old Rose/iPhone 13', unitPrice: 799, qty: 1, lineTotal: 799 }],
      total: 1768, customerName: 'Nees shah',
    })
    expect(subject).toContain('1747')
    expect(html).toContain('Nees shah')
    expect(html).toContain('SIlicon')
    expect(html).toContain('1768')
  })

  it('renders the delivery address and where to message for "delivered"', () => {
    const { html } = renderTransactionalEmail('delivered', {
      blanxerOrderNumber: '1747', items: [], total: 1768, customerName: 'Nees shah', address: 'Dulal chowk, Kapan',
    })
    expect(html).toContain('Dulal chowk, Kapan')
    expect(html).toContain('instagram.com/coversbee.nepal')
    expect(html).toContain('3-day damage replacement')
  })

  it('includes the Google review link and an SMS review heads-up for "delivered"', () => {
    const { html } = renderTransactionalEmail('delivered', {
      blanxerOrderNumber: '1747', items: [], total: 1768, customerName: 'Nees shah',
    })
    expect(html).toContain('https://g.page/r/CeedE59zZPfHEAI/review')
    expect(html.toLowerCase()).toContain('text')
  })

  for (const status of ['delivered', 'cancelled'] as const) {
    it(`has a template for status "${status}"`, () => {
      const { subject } = renderTransactionalEmail(status, { blanxerOrderNumber: '1', items: [], total: 0, customerName: 'Test' })
      expect(subject.length).toBeGreaterThan(0)
    })
  }

  it('renders distinct copy for each status', () => {
    const order = { blanxerOrderNumber: '1', items: [], total: 0, customerName: 'Test' }
    const rendered = (['delivered', 'cancelled'] as const).map(
      (status) => renderTransactionalEmail(status, order)
    )
    const subjects = new Set(rendered.map((r) => r.subject))
    const htmls = new Set(rendered.map((r) => r.html))
    expect(subjects.size).toBe(2)
    expect(htmls.size).toBe(2)
  })

  it('escapes HTML in customer name and item name/variant so it cannot inject markup', () => {
    const { html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1',
      items: [{ name: '<a href="https://evil.example">Click</a>', variant: '<script>x</script>', unitPrice: 1, qty: 1, lineTotal: 1 }],
      total: 1,
      customerName: '<b>Nasty</b> & co',
    })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<a href="https://evil.example">')
    expect(html).toContain('&lt;b&gt;Nasty&lt;/b&gt; &amp; co')
    expect(html).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;')
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;')
  })
})

describe('email shell branding', () => {
  it('includes the logo image sourced from NEXT_PUBLIC_APP_URL', () => {
    const { html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1', items: [], total: 0, customerName: 'Test',
    })
    expect(html).toContain(`src="${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/logo.png"`)
    expect(html).toContain('alt="CoversBee"')
  })
})

describe('escapeHtml', () => {
  it('escapes the five reserved HTML characters', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;')
  })
})

describe('unsubscribe link on transactional emails', () => {
  it('includes the customer id when provided', () => {
    const { html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1', items: [], total: 0, customerName: 'Test', customerId: 'cust-456',
    })
    expect(html).toContain('/unsubscribe?customer=cust-456')
  })
})

describe('item variant in transactional emails', () => {
  it('shows colour and model together when they are stored separately', () => {
    const { html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1', total: 799, customerName: 'Test',
      items: [{ name: 'Silicon', color: 'Old Rose', variant: 'iPhone 13', unitPrice: 799, qty: 1, lineTotal: 799 }],
    })
    expect(html).toContain('Silicon (Old Rose/iPhone 13)')
  })

  it('still shows the full label on older orders with no separate colour', () => {
    const { html } = renderTransactionalEmail('cancelled', {
      blanxerOrderNumber: '1', total: 799, customerName: 'Test',
      items: [{ name: 'Silicon', variant: 'Old Rose/iPhone 13', unitPrice: 799, qty: 1, lineTotal: 799 }],
    })
    expect(html).toContain('Silicon (Old Rose/iPhone 13)')
  })
})

describe('renderComebackEmail', () => {
  it('keeps paragraphs, escapes markup and links to unsubscribe', () => {
    const html = renderComebackEmail({ customerName: '<i>Asha</i>', message: 'First line\nsecond\n\n<b>Bold</b>', customerId: 'c1' })
    expect(html).toContain('Hi &lt;i&gt;Asha&lt;/i&gt;,')
    expect(html).toContain('<p>First line<br>second</p><p>&lt;b&gt;Bold&lt;/b&gt;</p>')
    expect(html).toContain('/unsubscribe?customer=c1')
  })
})

describe('offers in order emails', () => {
  const order = { blanxerOrderNumber: '7', items: [], total: 899, customerName: 'Asha', customerId: 'c1' }
  const item = { name: 'Ice Case', price: 699, offerPrice: 559, colours: ['Amber', 'Light'], phone: 'iPhone 15', otherPhones: [], slug: 'ice-case', image: 'https://x.test/a b.webp', note: "Lip gloss isn't included" }

  it('shows the code, prices and last day in the Delivered email', () => {
    const { subject, html } = renderTransactionalEmail('delivered', { ...order, offer: { code: 'BEE-ABC234', endsAt: '2027-01-10T18:15:00Z', items: [item] } })
    expect(subject).toContain('20% off')
    for (const text of ['BEE-ABC234', 'Rs 559', 'Rs 699', 'Amber and Light', 'your iPhone 15', 'https://x.test/a%20b.webp', '/product/ice-case', 'text message', 'only for the Ice Case', 'up to 2 cases in one order', 'returned, the code is cancelled', 'Lip gloss isn&#39;t included', '/unsubscribe?customer=c1', 'does not apply to any other product', '11:59 PM on Jan 10, 2027', '@coversbee.nepal']) expect(html).toContain(text)
  })

  it('has no offer when there is no code', () => {
    const { subject, html } = renderTransactionalEmail('delivered', { ...order, offer: null })
    expect(subject + html).not.toContain('20%')
  })

  it.each([['2026-12-27T08:00:00Z', '11:59 PM today, Dec 27, 2026'], ['2026-12-27T15:30:00Z', '11:59 PM tomorrow, Dec 28, 2026']])('says when an accessory can be added until (%s)', (now, words) => {
    const { html } = renderReceivedEmail({ ...order, offer: { code: null, endsAt: words.includes('today') ? '2026-12-27T18:15:00Z' : '2026-12-28T18:15:00Z', items: [item] } }, new Date(now))
    expect(html).toContain(words)
    expect(html).toContain('delivery costs nothing more')
    expect(html).toContain('3-day damage replacement')
  })

  it('leaves out an image that is not https', () => {
    const { html } = renderTransactionalEmail('delivered', { ...order, offer: { code: 'BEE-ABC234', endsAt: '2027-01-10T18:15:00Z', items: [{ ...item, image: 'javascript:alert(1)' }] } })
    expect(html).not.toContain('javascript:')
  })
})
