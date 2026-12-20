// Lazy loading of the composition tables (nutrition spec §4). Nothing loads while the feature is off.
// import.meta.glob keeps the build working when a table file is missing; a missing file is treated as an empty table.
import type { CompositionTable } from '../../db/types'
import type { ItemNutritionInfo, NutritionData, NutritionTableData } from '../../domain/nutrition'

export interface TableSource {
  name: string
  version?: string
  url?: string
  licence?: string
  attribution?: string
}
interface TableFile extends NutritionTableData { source?: TableSource }

const files = import.meta.glob('../../domain/nutrition-data/*.json') as Record<string, () => Promise<{ default: unknown }>>

async function read<T>(name: string): Promise<T | undefined> {
  const load = files[`../../domain/nutrition-data/${name}.json`]
  return load ? ((await load()).default as T) : undefined
}

export interface LoadedNutritionData {
  data: NutritionData
  /** The table the values mainly come from. Undefined when no table file exists. */
  source?: TableSource & { table: CompositionTable }
}

const cache = new Map<CompositionTable, Promise<LoadedNutritionData>>()

/** The chosen table plus USDA as fallback (§4). Cached per table. */
export function loadNutritionData(table: CompositionTable): Promise<LoadedNutritionData> {
  let p = cache.get(table)
  if (!p) {
    p = (async () => {
      const [items, main, usda] = await Promise.all([
        read<Record<string, ItemNutritionInfo>>('items'),
        read<TableFile>(table),
        table === 'usda' ? undefined : read<TableFile>('usda'),
      ])
      // The chosen table is missing: USDA stands in, so that the feature still works.
      const primary = main ?? usda
      const used: CompositionTable = main ? table : 'usda'
      const data: NutritionData = {
        items: items ?? {},
        table: { items: primary?.items ?? {} },
        ...(main && usda ? { fallback: { items: usda.items } } : {}),
      }
      return { data, source: primary?.source ? { ...primary.source, table: used } : undefined }
    })()
    cache.set(table, p)
  }
  return p
}
