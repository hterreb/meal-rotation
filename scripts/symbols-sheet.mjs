// Contact-sheet renderer for the pantry symbols. Each tile: the symbol at 64 px, then 32 and 24 px in light and dark.
//   node scripts/symbols-sheet.mjs [--group veg] [--ids a,b,c] [--out path.png]
// No filter = every drawn symbol. Default output: symbols-sheets/<name>.png in the repo root.
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const dir = resolve(root, 'src/assets/symbols')
const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }

const manifest = JSON.parse(readFileSync(resolve(dir, 'symbols.json'), 'utf8'))
const group = opt('group')
const idFilter = opt('ids')?.split(',').map((s) => s.trim()).filter(Boolean)
const drawn = new Set(readdirSync(dir).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)))

let ids = manifest.map((e) => e.id).filter((id) => drawn.has(id))
if (group) ids = ids.filter((id) => manifest.find((e) => e.id === id).group === group)
if (idFilter) {
  const unknown = idFilter.filter((id) => !drawn.has(id))
  if (unknown.length) { console.error(`not drawn or unknown: ${unknown.join(', ')}`); process.exit(1) }
  ids = idFilter
}
if (!ids.length) { console.error('no symbols match'); process.exit(1) }

const name = idFilter ? 'ids' : group ?? 'all'
const out = resolve(opt('out') ?? `${root}symbols-sheets/${name}.png`)
mkdirSync(dirname(out), { recursive: true })

const svg = (id, px) => readFileSync(resolve(dir, `${id}.svg`), 'utf8').trim().replace('<svg ', `<svg width="${px}" height="${px}" `)
const tile = (id) => `<div class="tile"><div class="big">${svg(id, 64)}</div>
<div class="row"><span class="light">${svg(id, 32)}${svg(id, 24)}</span><span class="dark">${svg(id, 32)}${svg(id, 24)}</span></div>
<div class="id">${id}</div></div>`

const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#EDF1F0;font:13px/1.3 system-ui,sans-serif;color:#17224D}
.grid{display:grid;grid-template-columns:repeat(auto-fill,164px);gap:12px;width:${Math.min(ids.length, 8) * 176}px}
.tile{width:164px}
.big{height:74px;display:flex;align-items:center;justify-content:center;background:#FFF;border:1px solid #D5DCDA;border-radius:12px;color:#17224D}
.row{display:flex;justify-content:center;gap:6px;margin-top:6px}
.row span{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:8px}
.light{background:#FFF;color:#17224D}
.dark{background:#1A2350;color:#EEF1F7}
.id{text-align:center;margin-top:4px;font-size:11px;word-break:break-all}
</style><div class="grid">${ids.map(tile).join('')}</div>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1400, height: 800 } })
  await page.setContent(html)
  await page.locator('.grid').screenshot({ path: out, animations: 'disabled' })
} finally {
  await browser.close()
}
console.log(out)
