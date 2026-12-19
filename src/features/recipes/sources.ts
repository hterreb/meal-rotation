// Recommended recipe sites, one for each language, with a collection page for each appliance.
// Both sites publish schema.org recipe data, so "From a link" imports them without an AI call (checked 19 December 2026).
import type { Device } from '../../db/types'
import type { Language } from '../../i18n/core'

export interface RecipeSource {
  name: string
  url: string
  byDevice: Record<Device, string>
}

const ck = (q: string) => `https://www.chefkoch.de/rs/s0/${q}/Rezepte.html`
const bbc = (collection: string) => `https://www.bbcgoodfood.com/recipes/collection/${collection}`

export const RECIPE_SOURCES: Record<Language, RecipeSource> = {
  en: {
    name: 'BBC Good Food',
    url: bbc('easy-dinner-recipes'),
    byDevice: {
      stove: bbc('one-pot-recipes'),
      oven: 'https://www.bbcgoodfood.com/search?q=traybake+dinner',
      airFryer: bbc('air-fryer-recipes'),
      slowCooker: bbc('slow-cooker-recipes'),
      pressureCooker: bbc('pressure-cooker-recipes'),
      grill: bbc('barbecue-recipes'),
      noCook: bbc('no-cook-recipes'),
    },
  },
  de: {
    name: 'Chefkoch',
    url: 'https://www.chefkoch.de/',
    byDevice: {
      stove: ck('one+pot'),
      oven: ck('ofengericht'),
      airFryer: ck('airfryer'),
      slowCooker: ck('slow+cooker'),
      pressureCooker: ck('schnellkochtopf'),
      grill: ck('grillen'),
      noCook: ck('ohne+kochen'),
    },
  },
}
