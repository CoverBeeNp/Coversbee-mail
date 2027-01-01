// A link with children opens as a dropdown under it in the sidebar.
export type NavLink = { href: string; label: string; children?: NavLink[] }
export type NavGroup = { label: string | null; links: NavLink[] }

// The sidebar follows the working day: see what needs doing, fulfil orders,
// then look after the money.
export const NAV_GROUPS: NavGroup[] = [
  { label: null, links: [{ href: '/overview', label: 'Today' }, { href: '/planner', label: 'Events & offers' }] },
  {
    label: 'Orders',
    links: [
      { href: '/orders', label: 'Orders' },
      { href: '/orders/outside-blanxer', label: 'Orders outside Blanxer' },
      { href: '/customers', label: 'Customers', children: [{ href: '/customers/retain', label: 'Retain Customer' }, { href: '/customers/codes', label: 'Discount codes' }] },
      { href: '/email-log', label: 'Email log' },
    ],
  },
  {
    label: 'Finance',
    links: [
      { href: '/finance', label: 'Data' },
      { href: '/finance/ads', label: 'Ads & sales' },
      { href: '/finance/website', label: 'Website' },
      { href: '/finance/restock', label: 'Restock', children: [{ href: '/finance/restock/slow', label: 'Slow stock' }] },
      { href: '/finance/expenses', label: 'Expenses', children: [{ href: '/finance/expenses/categories', label: 'Categories' }] },
      { href: '/finance/statements', label: 'Statements' },
    ],
  },
]

// Longest match wins, so /finance/expenses/categories lights up only
// "Categories", and /orders/outside-blanxer doesn't also light up "Orders".
export function activeHref(pathname: string, groups: NavGroup[] = NAV_GROUPS): string | undefined {
  return groups
    .flatMap((group) => group.links)
    .flatMap((link) => [link, ...(link.children ?? [])])
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
}
