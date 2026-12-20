import { appDe } from '../components/i18n'
import { shellDe } from '../components/shell-i18n'
import { errorDe } from '../components/error-i18n'
import { recipesDe } from '../features/recipes/i18n'
import { weekDe } from '../features/week/i18n'
import { onboardingDe } from '../features/onboarding/i18n'
import { pantryDe } from '../features/pantry/i18n'
import { settingsDe } from '../features/settings/i18n'
import { legalDe } from '../features/legal/i18n'
import { listDe } from '../features/list/i18n'
import { leftoversDe } from '../features/leftovers/i18n'
import { historyDe } from '../features/history/i18n'
import { nutritionDe } from '../features/nutrition/i18n'
import type { TextKey } from './en'

// German UI text (du-Form). Typed so it must have every English key.
export const de: Record<TextKey, string> = {
  ...weekDe,
  ...leftoversDe,
  ...historyDe,
  ...nutritionDe,
  'nav.label': '{appName} Navigation',
  'tab.week': 'Woche',
  'tab.recipes': 'Rezepte',
  'tab.pantry': 'Vorrat',
  'tab.leftovers': 'Reste',
  'tab.list': 'Liste',
  'week.title': 'Diese Woche',
  'week.empty': 'Zieh ein Lieblingsgericht auf einen Tag.',
  'recipes.title': 'Rezepte',
  'recipes.empty': 'Noch keine Rezepte. Füg einen Link ein oder mach ein Foto.',
  'pantry.title': 'Vorrat',
  'pantry.empty': 'Hier ist noch nichts. Scanne ein Regal oder wähle deine Basics.',
  'list.title': 'Liste',
  'list.empty': 'Noch nichts einzukaufen. Plane einen Tag, dann erscheint hier, was fehlt.',
  ...onboardingDe,
  ...recipesDe,
  ...pantryDe,
  ...settingsDe,
  ...legalDe,
  ...shellDe,
  ...listDe,
  ...appDe,
  ...errorDe,
}
