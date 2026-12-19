// Builds src/assets/symbols/symbols.json from the catalogue tables in meal-rotation-pantry-symbols-spec.md (§7)
// and writes the six reference symbols of §6 as SVG files. Run again after the spec changes:
//   node scripts/symbols-manifest.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'

const spec = readFileSync(new URL('../meal-rotation-pantry-symbols-spec.md', import.meta.url), 'utf8')
const outDir = new URL('../src/assets/symbols/', import.meta.url)
mkdirSync(outDir, { recursive: true })

const FORMS = [...spec.matchAll(/^\| `([a-z-]+)` \| [^|]+\| [^|]+\| `<(?:path|rect|ellipse)/gm)].map((m) => m[1])
if (FORMS.length !== 18) throw new Error(`expected 18 forms, found ${FORMS.length}`)
const MARKS = ['frozen', 'plant-based', 'smoked', 'wholegrain']

const catalogue = spec.slice(spec.indexOf('## 7. Catalogue'), spec.indexOf('## 8. Market notes'))
const symbols = []
for (const m of catalogue.matchAll(/^\| `([a-z0-9-]+)` \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)) {
  const [, id, en, de, draw] = m
  const form = draw.match(/^`([a-z-]+)`/)?.[1] ?? null
  if (form && !FORMS.includes(form)) throw new Error(`${id}: unknown form ${form}`)
  const marks = [...draw.matchAll(/mark: ([a-z-]+)/g)].map((x) => x[1])
  for (const k of marks) if (!MARKS.includes(k)) throw new Error(`${id}: unknown mark ${k}`)
  symbols.push({ id, group: id.split('-')[0], en: en.trim(), de: de.trim(), form, marks, draw: draw.trim() })
}
const expected = [...catalogue.matchAll(/^### 7\.\d+ .*\((\d+)\)$/gm)].reduce((n, x) => n + +x[1], 0)
if (symbols.length !== expected) throw new Error(`group headings promise ${expected} symbols, found ${symbols.length}`)
if (new Set(symbols.map((s) => s.id)).size !== symbols.length) throw new Error('duplicate id')
writeFileSync(new URL('symbols.json', outDir), JSON.stringify(symbols, null, 1) + '\n')

// §6 reference symbols: copied verbatim, never overwritten.
const refs = spec.slice(spec.indexOf('## 6. Reference symbols'), spec.indexOf('## 7. Catalogue'))
let n = 0
for (const m of refs.matchAll(/^`([a-z0-9-]+)`\n\n```svg\n(<svg[^\n]+)\n```/gm)) {
  const file = new URL(`${m[1]}.svg`, outDir)
  if (!existsSync(file)) writeFileSync(file, m[2] + '\n')
  n++
}
if (n !== 6) throw new Error(`expected 6 reference symbols, found ${n}`)
console.log(`${symbols.length} symbols, ${FORMS.length} forms, ${n} reference SVGs`)
