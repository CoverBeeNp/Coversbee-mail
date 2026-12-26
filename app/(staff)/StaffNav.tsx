'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { NAV_GROUPS, activeHref, type NavLink } from '@/lib/navigation'
import { SyncBlanxerButton } from './orders/SyncBlanxerButton'
import { UserMenu } from './UserMenu'

function linkClass(isActive: boolean): string {
  return `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-gold text-ink' : 'text-white/70 hover:bg-white/10 hover:text-white'
  }`
}

// Opens while you're anywhere in its section, and the arrow opens or closes it
// from elsewhere. Clicking the link itself goes to the page and opens it.
function DropdownLink({ link, active, pathname, onNavigate }: { link: NavLink; active: string | undefined; pathname: string; onNavigate: () => void }) {
  const inSection = pathname === link.href || pathname.startsWith(`${link.href}/`)
  const [toggled, setToggled] = useState<boolean | null>(null)
  const open = toggled ?? inSection
  const children = link.children ?? []

  return (
    <>
      <div className="flex items-center gap-1">
        <Link
          href={link.href}
          onClick={() => {
            setToggled(true)
            onNavigate()
          }}
          aria-current={link.href === active ? 'page' : undefined}
          className={`flex-1 ${linkClass(link.href === active)}`}
        >
          {link.label}
        </Link>
        <button
          type="button"
          onClick={() => setToggled(!open)}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} ${link.label} pages`}
          className="rounded-lg p-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          <svg aria-hidden viewBox="0 0 16 16" className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>
      {open &&
        children.map((child) => (
          <Link
            key={child.href}
            href={child.href}
            onClick={onNavigate}
            aria-current={child.href === active ? 'page' : undefined}
            className={`ml-4 ${linkClass(child.href === active)}`}
          >
            {child.label}
          </Link>
        ))}
    </>
  )
}

export function StaffNav({ email }: { email: string | null }) {
  const pathname = usePathname()
  const active = activeHref(pathname)
  // Phones only: the pages sit behind a menu button. Always shown from md up.
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <aside className="sticky top-0 z-20 flex max-h-dvh shrink-0 flex-col bg-ink md:h-screen md:w-60 print:hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 md:block md:space-y-4 md:px-3 md:pb-2 md:pt-4">
        <Link href="/overview" onClick={closeMenu} aria-label="Coversbee Data home" className="flex items-center gap-2 rounded-lg transition-opacity hover:opacity-80 md:px-2 md:py-1">
          <Image src="/logo.png" alt="" width={28} height={27} priority />
          <span className="whitespace-nowrap text-sm font-bold text-white">Coversbee Data</span>
        </Link>
        <div className="flex items-center gap-2 md:block">
          <SyncBlanxerButton />
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="staff-menu"
            className="rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-white md:hidden"
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      <div id="staff-menu" className={`${menuOpen ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col md:flex`}>
        <nav aria-label="Pages" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.links[0].href} className="flex shrink-0 flex-col gap-0.5">
              {group.label && <p className="px-3 pb-1 text-sm text-white/55">{group.label}</p>}
              {group.links.map((link) =>
                link.children ? (
                  <DropdownLink key={link.href} link={link} active={active} pathname={pathname} onNavigate={closeMenu} />
                ) : (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closeMenu}
                    aria-current={link.href === active ? 'page' : undefined}
                    className={linkClass(link.href === active)}
                  >
                    {link.label}
                  </Link>
                )
              )}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <UserMenu email={email} />
        </div>
      </div>
    </aside>
  )
}
