// Leftovers text (feature spec: meal-rotation-leftovers-feature.md). Wording rules: "eat by", never "safe until" (§6, §10).
export const leftoversEn = {
  'leftovers.place.fridge': 'Fridge',
  'leftovers.place.freezer': 'Freezer',
  'leftovers.place.kitchen': 'Kitchen',
  'leftovers.label': 'Leftovers',
  'leftovers.portions.one': '1 portion',
  'leftovers.portions.other': '{count} portions',
  'leftovers.portions.less': 'One portion less',
  'leftovers.portions.more': 'One portion more',
  'leftovers.eatBy': 'Eat by {day}',
  'leftovers.reheat': 'Reheat until steaming hot, and only once.',
  'leftovers.doubt': 'When in doubt, throw it out.',
  'leftover.useUp': 'Leftover {title}? Eat by {eatBy}. {portions}',
  'leftover.swapIn': 'Swap in leftover {title}? Last day. {portions}',
  'leftover.fromFreezer': '{title}: from the freezer, no cooking. {portions}',
} as const

export const leftoversDe: Record<keyof typeof leftoversEn, string> = {
  'leftovers.place.fridge': 'Kühlschrank',
  'leftovers.place.freezer': 'Gefrierfach',
  'leftovers.place.kitchen': 'Küche',
  'leftovers.label': 'Reste',
  'leftovers.portions.one': '1 Portion',
  'leftovers.portions.other': '{count} Portionen',
  'leftovers.portions.less': 'Eine Portion weniger',
  'leftovers.portions.more': 'Eine Portion mehr',
  'leftovers.eatBy': 'Essen bis {day}',
  'leftovers.reheat': 'Bis es dampft erhitzen, und nur einmal.',
  'leftovers.doubt': 'Im Zweifel lieber wegwerfen.',
  'leftover.useUp': 'Reste von {title}? Essen bis {eatBy}. {portions}',
  'leftover.swapIn': 'Reste von {title} stattdessen? Letzter Tag. {portions}',
  'leftover.fromFreezer': '{title}: aus dem Gefrierfach, ohne Kochen. {portions}',
}
