import { R2_WIDTHS } from '#shared/utils/images'

/**
 * Converts a photo to the three WebP widths the store serves, in the browser (Workers can't run
 * image libraries). Returns the blobs plus the 1600px version's dimensions.
 */
export async function toWebpSizes(file: File): Promise<{ blobs: Record<number, Blob>, width: number, height: number }> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP photo')
  if (file.size > 20 * 1024 * 1024) throw new Error('That photo is over 20 MB')
  const bitmap = await createImageBitmap(file)
  const blobs: Record<number, Blob> = {}
  let width = 0
  let height = 0
  for (const target of R2_WIDTHS) {
    const scale = Math.min(1, target / bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (!blob || blob.type !== 'image/webp') throw new Error('Your browser can’t create WebP images. Try Chrome, Edge or Firefox.')
    blobs[target] = blob
    width = canvas.width
    height = canvas.height
  }
  bitmap.close()
  return { blobs, width, height }
}
