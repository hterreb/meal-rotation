// Dev-only sample data so the Week tab can be tried. Imported through `import.meta.env.DEV` only; never shipped.
import { db } from '../db/db'
import type { IngredientLine, PantryItem, Recipe, RotationSlot, Weekday } from '../db/types'
import { matchIngredient } from '../domain/match'
import { ensureWeek } from '../db/week'

type Seed = { title: string; time: number; effort: 'quick' | 'normal' | 'slow'; servings: number; lines: string[]; days: Weekday[] }

const SEEDS: Seed[] = [
  { title: 'Spinach lasagne', time: 60, effort: 'slow', servings: 4, days: [1], lines: ['Spinach', 'Ricotta', 'Lasagne sheets', 'Passata', 'Onion', 'Garlic', 'Parmesan', 'Olive oil', 'Salt'] },
  { title: 'Shepherd’s pie', time: 75, effort: 'slow', servings: 4, days: [1], lines: ['Minced beef', 'Potatoes', 'Carrots', 'Onion', 'Peas', 'Butter', 'Milk'] },
  { title: 'Fish tacos', time: 25, effort: 'quick', servings: 4, days: [2], lines: ['White fish fillets', 'Corn tortillas', 'Red cabbage', 'Limes', 'Soured cream', 'Chilli flakes', 'Salt', 'Olive oil'] },
  { title: 'Bean burritos', time: 30, effort: 'quick', servings: 4, days: [2], lines: ['Black beans', 'Tortillas', 'Rice', 'Cheese', 'Onion', 'Tomatoes'] },
  { title: 'Chickpea dal', time: 30, effort: 'quick', servings: 4, days: [], lines: ['Chickpeas', 'Red lentils', 'Coconut milk', 'Onion', 'Garlic', 'Ginger', 'Spinach'] },
  { title: 'Lemon chicken traybake', time: 45, effort: 'normal', servings: 4, days: [4], lines: ['Chicken thighs', 'Lemons', 'Potatoes', 'Garlic', 'Olive oil', 'Rosemary'] },
  { title: 'Sausage pasta', time: 25, effort: 'quick', servings: 4, days: [4], lines: ['Sausages', 'Pasta', 'Tomatoes', 'Onion', 'Parmesan', 'Olive oil'] },
  { title: 'Homemade pizza', time: 40, effort: 'normal', servings: 4, days: [5], lines: ['Flour', 'Yeast', 'Passata', 'Mozzarella', 'Tomatoes', 'Olive oil', 'Salt'] },
  { title: 'Mushroom risotto', time: 35, effort: 'normal', servings: 4, days: [7], lines: ['Arborio rice', 'Mushrooms', 'Onion', 'Parmesan', 'White wine', 'Butter', 'Vegetable stock'] },
  { title: 'Sunday roast', time: 120, effort: 'slow', servings: 6, days: [7], lines: ['Chicken', 'Potatoes', 'Carrots', 'Onion', 'Butter', 'Thyme', 'Salt'] },
  { title: 'Roast veg bowls', time: 40, effort: 'normal', servings: 2, days: [], lines: ['Sweet potatoes', 'Broccoli', 'Chickpeas', 'Rice', 'Olive oil', 'Lemons'] },
]

const AT_HOME = ['Olive oil', 'Salt', 'Onion', 'Garlic', 'Rice', 'Pasta', 'Butter', 'Eggs', 'Flour', 'Parmesan', 'Potatoes', 'Tomatoes', 'Passata', 'Spinach', 'Carrots', 'Milk', 'Cheese', 'Chickpeas']

/** Replace recipes, rotation, pantry and the current week with ~11 sample recipes. */
export async function loadSampleData(now: Date, locale: string): Promise<void> {
  const recipes: Recipe[] = []
  const lines: IngredientLine[] = []
  const days = new Map<Weekday, string[]>()
  SEEDS.forEach((s, i) => {
    const id = `seed-${i + 1}`
    recipes.push({ id, title: s.title, servings: s.servings, steps: [], totalTime: s.time, sourceType: 'manual', tags: { effort: s.effort } })
    s.lines.forEach((raw, j) => {
      const m = matchIngredient(raw)
      lines.push({ id: `${id}-l${j}`, recipeId: id, rawText: raw, itemId: m.itemId, matchConfidence: m.confidence })
    })
    for (const d of s.days) days.set(d, [...(days.get(d) ?? []), id])
  })
  const slots: RotationSlot[] = [...days].map(([weekday, recipeIds]) => ({ id: `slot-${weekday}`, weekday, recipeIds, nextIndex: 0 }))
  const pantry: PantryItem[] = AT_HOME.map((n) => matchIngredient(n).itemId)
    .filter((x): x is string => !!x)
    .map((itemId) => ({ itemId, state: 'in stock' as const, isStaple: false, source: 'manual' as const, updatedAt: Date.now() }))

  await db.transaction('rw', [db.recipes, db.ingredientLines, db.rotationSlots, db.pantryItems, db.weekPlans, db.suggestionFeedback], async () => {
    await Promise.all([db.recipes.clear(), db.ingredientLines.clear(), db.rotationSlots.clear(), db.weekPlans.clear(), db.suggestionFeedback.clear()])
    await db.recipes.bulkPut(recipes)
    await db.ingredientLines.bulkPut(lines)
    await db.rotationSlots.bulkPut(slots)
    await db.pantryItems.bulkPut(pantry)
  })
  await ensureWeek(now, locale)
}
