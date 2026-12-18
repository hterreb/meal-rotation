// English UI text. Flat keys; {param} is replaced by t(). `{appName}` is always available.
// Voice: short, warm, sentence case, verbs on buttons.
export const en = {
  'nav.label': '{appName} navigation',
  'tab.week': 'Week',
  'tab.recipes': 'Recipes',
  'tab.pantry': 'Pantry',
  'tab.list': 'List',
  'week.title': 'This week',
  'week.empty': 'Drag a favourite onto a day.',
  'recipes.title': 'Recipes',
  'recipes.empty': 'No recipes yet. Paste a link or take a picture.',
  'pantry.title': 'Pantry',
  'pantry.empty': 'Nothing here yet. Scan a shelf or pick your staples.',
  'list.title': 'List',
  'list.empty': 'Nothing to buy yet. Plan a day and the missing items show up here.',
} as const

export type TextKey = keyof typeof en
