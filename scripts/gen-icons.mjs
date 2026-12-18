// One-off: renders the design doc's app icon proposal to PNGs in public/. Run: node scripts/gen-icons.mjs
import sharp from 'sharp'
const glyph = `<g transform="rotate(-6 60 66)"><rect x="25" y="36" width="70" height="62" rx="8" fill="#FFFFFF"/><rect x="36" y="62" width="48" height="6" rx="3" fill="#D3DAD8"/><rect x="36" y="76" width="32" height="6" rx="3" fill="#D3DAD8"/></g><circle cx="60" cy="37" r="15" fill="#FFD23F"/>`
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="27" fill="#17224D"/>${glyph}</svg>`
// Full-bleed (no rounded corners) for maskable and apple-touch; glyph shrunk into the 80% safe zone.
const bleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#17224D"/><g transform="translate(12 12) scale(.8)">${glyph}</g></svg>`
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#17224D"/>${glyph}</svg>`
const out = [
  ['pwa-192x192.png', rounded, 192],
  ['pwa-512x512.png', rounded, 512],
  ['maskable-512x512.png', bleed, 512],
  ['apple-touch-icon.png', full, 180],
]
for (const [name, svg, size] of out) await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/${name}`)
