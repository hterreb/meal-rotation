import { useEffect, useState } from 'react'

/** Stored recipe photos: long edge in px. */
export const MAX_EDGE = 1200

/** Photos sent to the AI: long edge in px. Matches the Worker cap. */
export const UPLOAD_EDGE = 1600

/** The browser cannot decode the photo (e.g. HEIC outside Safari). Shown to the user. */
export class ImageDecodeError extends Error {
  constructor() {
    super('image_unreadable')
    this.name = 'ImageDecodeError'
  }
}

/** Downscale to at most `maxEdge` px (default 1200) on the long edge, JPEG. Throws ImageDecodeError when the photo cannot be decoded: the original is never returned. */
export async function downscale(file: File, maxEdge = MAX_EDGE): Promise<File> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ImageDecodeError()
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageDecodeError()
    ctx.fillStyle = '#fff' // transparent PNGs would turn black as JPEG
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
    if (!blob || blob.type !== 'image/jpeg') throw new ImageDecodeError()
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } finally {
    bmp.close()
  }
}

/** Any image Blob (e.g. from a page import) shrunk for storage. */
export async function downscaleBlob(blob: Blob): Promise<Blob> {
  return downscale(new File([blob], 'photo', { type: blob.type }))
}

export function base64ToBlob(base64: string, contentType: string): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: contentType })
}

/** Object URL for a Blob, revoked on change and unmount. */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}
