import { appEn } from '../components/i18n'
import { shellEn } from '../components/shell-i18n'
import { errorEn } from '../components/error-i18n'
import { recipesEn } from '../features/recipes/i18n'
import { weekEn } from '../features/week/i18n'
import { onboardingEn } from '../features/onboarding/i18n'
import { pantryEn } from '../features/pantry/i18n'
import { settingsEn } from '../features/settings/i18n'
import { legalEn } from '../features/legal/i18n'
import { listEn } from '../features/list/i18n'
import { leftoversEn } from '../features/leftovers/i18n'
import { historyEn } from '../features/history/i18n'
import { nutritionEn } from '../features/nutrition/i18n'
// English UI text. Flat keys; {param} is replaced by t(). `{appName}` is always available.
// Voice: short, warm, sentence case, verbs on buttons.
export const en = {
  ...weekEn,
  ...leftoversEn,
  ...historyEn,
  ...nutritionEn,
  'nav.label': '{appName} navigation',
  'tab.week': 'Week',
  'tab.recipes': 'Recipes',
  'tab.pantry': 'Pantry',
  'tab.leftovers': 'Leftovers',
  'tab.list': 'List',
  'week.title': 'This week',
  'week.empty': 'Drag a favourite onto a day.',
  'recipes.title': 'Recipes',
  'recipes.empty': 'No recipes yet. Paste a link or take a picture.',
  'pantry.title': 'Pantry',
  'pantry.empty': 'Nothing here yet. Scan a shelf or pick your staples.',
  'list.title': 'List',
  'list.empty': 'Nothing to buy yet. Plan a day and the missing items show up here.',
  ...onboardingEn,
  ...recipesEn,
  ...pantryEn,
  ...settingsEn,
  ...legalEn,
  ...shellEn,
  ...listEn,
  ...appEn,
  ...errorEn,
} as const

export type TextKey = keyof typeof en
