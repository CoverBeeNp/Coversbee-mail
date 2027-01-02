import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

let staff: unknown
let row: { path: string; name: string } | null
vi.mock('@/lib/auth/requireStaff', () => ({ requireStaff: async () => staff }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }),
    storage: { from: () => ({ download: async () => ({ data: new Blob(['file'], { type: 'text/html' }), error: null }) }) },
  }),
}))

import { GET } from './route'

const open = (id = '11111111-1111-4111-8111-111111111111') => GET(new NextRequest(`http://localhost/api/bills/${id}`), { params: Promise.resolve({ id }) })

beforeEach(() => {
  staff = {}
  row = { path: 'e/a.pdf', name: "Ma's bill (1).pdf" }
})

it('sends the file as the type it was accepted as', async () => {
  const response = await open()
  expect(response.status).toBe(200)
  expect(await response.text()).toBe('file')
  expect(response.headers.get('content-type')).toBe('application/pdf')
  expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  expect(response.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''Ma%27s%20bill%20%281%29.pdf")
})

it('sends nothing to signed-out visitors, or for a bill that is gone', async () => {
  staff = null
  expect((await open()).status).toBe(401)
  staff = {}
  row = null
  expect((await open()).status).toBe(404)
  expect((await open('nope')).status).toBe(404)
})
