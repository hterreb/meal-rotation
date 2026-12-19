// Minimal JPEG, PNG and WEBP headers for tests: just enough bytes for imageSize in worker/index.ts.
const be16 = (n: number) => [n >> 8, n & 255]
const be32 = (n: number) => [...be16(Math.floor(n / 65536)), ...be16(n % 65536)]
export const ascii = (t: string) => [...t].map((c) => c.charCodeAt(0))
export const jpegHeader = (w: number, h: number, sof = 0xc0) =>
  Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...be16(16), ...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, sof, ...be16(17), 8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
export const pngHeader = (w: number, h: number) =>
  Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii('IHDR'), ...be32(w), ...be32(h), 8, 2, 0, 0, 0, 0, 0, 0, 0])
export const riff = (chunk: number[]) => Uint8Array.from([...ascii('RIFF'), ...be32(0).reverse(), ...ascii('WEBP'), ...chunk])
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255]
export const webpHeader = (kind: 'VP8 ' | 'VP8L' | 'VP8X', w: number, h: number) => {
  if (kind === 'VP8 ') return riff([...ascii(kind), 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, w >> 8, h & 255, h >> 8])
  if (kind === 'VP8L') {
    const bits = (w - 1) | ((h - 1) << 14)
    return riff([...ascii(kind), 0, 0, 0, 0, 0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >> 24) & 255])
  }
  return riff([...ascii(kind), 10, 0, 0, 0, 0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)])
}
