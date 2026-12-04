import type { Metadata } from 'next'

// The page is a Client Component, which can't export metadata, so its tab
// title is set here.
export const metadata: Metadata = { title: 'New customer' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
