// The rules for a bill's file, shared by the form and the server.
export const BILL_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const BILL_MAX_MB = 2
export const BILL_MAX_BYTES = BILL_MAX_MB * 1024 * 1024
export const BILLS_PER_EXPENSE = 10

export type Bill = { id: string; expenseId: string; name: string; sizeBytes: number; isPdf: boolean }

// What is wrong with a file, or null.
export function billProblem(name: unknown, type: unknown, size: unknown): string | null {
  const label = typeof name === 'string' && name.trim() ? `"${name.trim().slice(0, 60)}"` : 'This file'
  if (typeof type !== 'string' || !Object.hasOwn(BILL_TYPES, type)) return `${label} can't be added. Use a PDF or a JPG, PNG or WebP photo.`
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) return `${label} is empty.`
  return size > BILL_MAX_BYTES ? `${label} is over ${BILL_MAX_MB} MB.` : null
}
