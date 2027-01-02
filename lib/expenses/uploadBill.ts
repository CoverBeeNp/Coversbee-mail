import { createBrowserClient } from '@/lib/supabase/client'
import { billProblem } from './billFiles'
import { finishBill, startBill } from './bills'

// Enough to read small print, at about a tenth of a phone photo's size.
const MAX_SIDE = 2000
const QUALITY = 0.8
const KEEP_BELOW = 500 * 1024

// Photos are made smaller, so the free storage lasts. A PDF, a small photo or
// one the browser can't read stays as it is.
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= KEEP_BELOW) return file
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    const context = canvas.getContext('2d')!
    // A see-through picture would turn black as a JPG.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

// replaces: the id of the bill this one takes the place of. Returns what went
// wrong, or null when the bill is saved.
export async function uploadBill(expenseId: string, original: File, replaces?: string): Promise<string | null> {
  // The limit is on the file as picked, not on what it shrinks to.
  const problem = billProblem(original.name, original.type, original.size)
  if (problem) return problem
  const file = await shrink(original)
  const place = await startBill(expenseId, file.name, file.type, file.size, replaces !== undefined)
  if ('problem' in place) return place.problem
  const { error } = await createBrowserClient().storage.from('bills').uploadToSignedUrl(place.path, place.token, file, { contentType: file.type })
  if (error) return `"${original.name}" didn't upload: ${error.message}`
  return finishBill(expenseId, place.path, file.name, replaces)
}
