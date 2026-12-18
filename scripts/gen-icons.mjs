// Renders the app icon (fridge door + weekday magnets) from SVG to public/. Run: node scripts/gen-icons.mjs [sheetPath]
import sharp from 'sharp'
import { writeFileSync } from 'node:fs'

const INK = '#17224D', ENAMEL = '#EDF1F0', RULE = '#D3DAD8'
const MAGNETS = ['#FF6B4A', '#FF9A2E', '#FFD23F', '#5CCB6B', '#6EA8FF', '#B08CFF', '#FF7DB0'] // Mo..Su
// Glyph on a 120 grid: an enamel card, held by a row of seven magnets (one per weekday).
const dots = MAGNETS.map((c, i) => `<circle cx="${22 + i * 12.67}" cy="38" r="7" fill="${c}"/>`).join('')
const glyph = `<rect x="14" y="30" width="92" height="76" rx="10" fill="${ENAMEL}"/><rect x="28" y="58" width="64" height="8" rx="4" fill="${RULE}"/><rect x="28" y="74" width="44" height="8" rx="4" fill="${RULE}"/><rect x="28" y="90" width="52" height="8" rx="4" fill="${RULE}"/>${dots}`
const svg = (body, rx = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="${rx}" fill="${INK}"/>${body}</svg>`
const rounded = svg(glyph, 27)
const full = svg(glyph)
const maskable = svg(`<g transform="translate(18 18) scale(.7)">${glyph}</g>`) // glyph inside the central 70% (safe zone is 80%)
const faviconSvg = svg(glyph, 27)

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${INK}"/>
<g transform="translate(70 135) scale(3.1)">${svg(glyph, 27).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
<text x="500" y="300" font-family="Helvetica, Arial, sans-serif" font-weight="800" font-size="104" fill="#FFFFFF">Meal Chaser</text>
<text x="500" y="370" font-family="Helvetica, Arial, sans-serif" font-size="38" fill="#A9B2C7">Pin recipes to weekdays.</text>
<text x="500" y="418" font-family="Helvetica, Arial, sans-serif" font-size="38" fill="#A9B2C7">Rotate them week by week.</text>
${MAGNETS.map((c, i) => `<circle cx="${520 + i * 56}" cy="500" r="20" fill="${c}"/>`).join('')}</svg>`

writeFileSync('public/favicon.svg', faviconSvg)
const out = [
  ['pwa-192x192.png', rounded, 192],
  ['pwa-512x512.png', rounded, 512],
  ['maskable-512x512.png', maskable, 512],
  ['apple-touch-icon.png', full, 180], // iOS rounds the corners itself
  ['favicon-32x32.png', rounded, 32],
]
for (const [name, s, size] of out) await sharp(Buffer.from(s)).resize(size, size).png().toFile(`public/${name}`)
await sharp(Buffer.from(og)).png().toFile('public/og-image.png')

// Contact sheet (review aid, not shipped): every size on enamel, plus a 48px legibility check.
const sheetPath = process.argv[2]
if (sheetPath) {
  const items = [['pwa-512x512.png', 256], ['maskable-512x512.png', 256], ['pwa-192x192.png', 192], ['apple-touch-icon.png', 180], ['pwa-512x512.png', 48], ['pwa-512x512.png', 32], ['favicon-32x32.png', 32]]
  const comps = []; let x = 20
  for (const [f, s] of items) { comps.push({ input: await sharp(`public/${f}`).resize(s, s).png().toBuffer(), left: x, top: 20 + (256 - s) }); x += s + 20 }
  const maskCircle = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><circle cx="128" cy="128" r="128" fill="#fff"/></svg>`)).png().toBuffer()
  const circ = await sharp('public/maskable-512x512.png').resize(256, 256).composite([{ input: maskCircle, blend: 'dest-in' }]).png().toBuffer()
  comps.push({ input: circ, left: 20, top: 296 })
  const og2 = await sharp('public/og-image.png').resize(480, 252).toBuffer()
  comps.push({ input: og2, left: 320, top: 296 })
  await sharp({ create: { width: x, height: 570, channels: 4, background: '#888' } }).composite(comps).png().toFile(sheetPath)
}
