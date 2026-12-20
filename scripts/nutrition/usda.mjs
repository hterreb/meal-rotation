// USDA FoodData Central extractor for the nutrition feature (spec §4, §11).
// Reads scripts/nutrition/usda-map.json ({ catalogId: { ref: fdc_id, name } }) and the downloaded CSV tables,
// writes src/domain/nutrition-data/usda.json. Every number comes from the downloaded tables.
//
// Run (Node 24):  node scripts/nutrition/usda.mjs [srDir] [ffDir]
// Defaults: scripts/nutrition/sources/usda/sr/FoodData_Central_sr_legacy_food_csv_2018-04
//           scripts/nutrition/sources/usda/ff/FoodData_Central_foundation_food_csv_2026-10-29
// Download: https://fdc.nal.usda.gov/download-datasets  (SR Legacy April 2018 CSV, Foundation Foods CSV 2026-10-29)
//
// v = per 100 g edible portion: [kcal, fat g, saturates g, carbohydrate g, sugars g, fibre g, protein g, salt g].
// Salt = sodium mg x 2.5 / 1000. Missing nutrient = null.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const srDir = process.argv[2] ?? join(here, 'sources/usda/sr/FoodData_Central_sr_legacy_food_csv_2018-04')
const ffDir = process.argv[3] ?? join(here, 'sources/usda/ff/FoodData_Central_foundation_food_csv_2026-10-29')
const mapPath = join(here, 'usda-map.json')
const outPath = join(root, 'src/domain/nutrition-data/usda.json')

// Nutrient ids (nutrient.csv): 1008 Energy kcal; 2047/2048 Atwater energy kcal (Foundation entries without 1008).
const N = { energy: ['1008', '2047', '2048'], fat: ['1004'], sat: ['1258'], carb: ['1005'], sugars: ['2000', '1063'], fibre: ['1079'], protein: ['1003'], sodium: ['1093'] }

function parseLine(line) {
  const out = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' } else cur += c
  }
  out.push(cur)
  return out
}

function readCsv(file, onRow) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  const head = parseLine(lines[0])
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue
    const cells = parseLine(lines[i])
    const row = {}
    head.forEach((h, j) => { row[h] = cells[j] })
    onRow(row)
  }
}

const map = JSON.parse(readFileSync(mapPath, 'utf8'))
const wanted = new Set(Object.values(map).map((m) => String(m.ref)))

// fdc_id -> { desc, set, nutrients: { nutrient_id: amount } }
const foods = new Map()
for (const [dir, set, type] of [[srDir, 'SR Legacy', 'sr_legacy_food'], [ffDir, 'Foundation', 'foundation_food']]) {
  const ids = new Set()
  readCsv(join(dir, 'food.csv'), (r) => {
    if (r.data_type === type && wanted.has(r.fdc_id)) { ids.add(r.fdc_id); foods.set(r.fdc_id, { desc: r.description, set, nutrients: {} }) }
  })
  readCsv(join(dir, 'food_nutrient.csv'), (r) => {
    if (ids.has(r.fdc_id) && r.amount !== '') foods.get(r.fdc_id).nutrients[r.nutrient_id] = Number(r.amount)
  })
}

const round = (x) => (x == null ? null : Math.round(x * 100) / 100)
const pick = (nut, ids) => { for (const id of ids) if (nut[id] != null) return nut[id]; return null }

const items = {}
const problems = []
const outliers = []
for (const [id, m] of Object.entries(map).sort(([a], [b]) => a.localeCompare(b))) {
  const f = foods.get(String(m.ref))
  if (!f) { problems.push(`${id}: fdc_id ${m.ref} not found in the downloaded tables`); continue }
  const n = f.nutrients
  const sodium = pick(n, N.sodium)
  const v = [
    pick(n, N.energy), pick(n, N.fat), pick(n, N.sat), pick(n, N.carb), pick(n, N.sugars), pick(n, N.fibre), pick(n, N.protein),
    sodium == null ? null : (sodium * 2.5) / 1000,
  ].map(round)
  items[id] = { ref: String(m.ref), v }
  if (m.name && m.name !== f.desc) problems.push(`${id}: map name "${m.name}" differs from data "${f.desc}"`)
  const [kcal, fat, , carb, , fibre, prot] = v
  if (kcal != null && fat != null && carb != null && prot != null) {
    const est = 9 * fat + 4 * carb + 4 * prot + 2 * (fibre ?? 0)
    if (Math.abs(kcal - est) > 20 && Math.abs(kcal - est) > 0.25 * est) outliers.push(`${id} (${f.set} ${m.ref} ${f.desc}): kcal ${kcal} vs estimate ${Math.round(est)}`)
  } else problems.push(`${id} (${m.ref} ${f.desc}): missing energy/fat/carb/protein -> ${JSON.stringify(v)}`)
}

const out = {
  source: {
    name: 'USDA FoodData Central',
    version: 'SR Legacy (April 2018); Foundation Foods (October 2026) for a few gaps',
    url: 'https://fdc.nal.usda.gov/',
    licence: 'CC0 1.0',
    attribution: 'U.S. Department of Agriculture, Agricultural Research Service, Beltsville Human Nutrition Research Center. FoodData Central. [Internet]. Available from https://fdc.nal.usda.gov/.',
  },
  items,
}
writeFileSync(outPath, JSON.stringify(out) + '\n')
console.log(`wrote ${outPath}: ${Object.keys(items).length} items`)
if (problems.length) console.log(`\nPROBLEMS (${problems.length}):\n` + problems.join('\n'))
console.log(`\nENERGY OUTLIERS (${outliers.length}):\n` + outliers.join('\n'))
