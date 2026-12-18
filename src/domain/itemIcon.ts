// Emoji icon per catalog item for the pantry tiles. Native emoji only, Unicode 14 or older
// (iOS 15.4+ / Android 12). Items without a map entry fall back to their aisle emoji.
import { CATALOG, type AisleId } from './catalog'

export const AISLE_ICONS: Record<AisleId, string> = {
  produce: '🥬', bakery: '🍞', meat_fish: '🥩', dairy_eggs: '🥛', frozen: '🧊', pasta_grains: '🌾',
  canned_jars: '🥫', baking: '🧁', spices: '🧂', oils_condiments: '🫙', drinks: '🥤', other: '🛒',
}

export const NEUTRAL_ICON = '🛒'

const ICONS: Record<string, string> = {
  // produce
  tomato: '🍅', cherry_tomato: '🍅', cucumber: '🥒', bell_pepper: '🫑', zucchini: '🥒', eggplant: '🍆',
  carrot: '🥕', onion: '🧅', spring_onion: '🧅', shallot: '🧅', garlic: '🧄', potato: '🥔', sweet_potato: '🍠',
  broccoli: '🥦', cauliflower: '🥦', spinach: '🥬', lettuce: '🥬', arugula: '🥬', kale: '🥬',
  white_cabbage: '🥬', red_cabbage: '🥬', leek: '🥬', celery: '🥬', mushroom: '🍄', green_beans: '🫘',
  asparagus: '🥬', pumpkin: '🎃', butternut_squash: '🎃', avocado: '🥑', lemon: '🍋', lime: '🍋',
  orange: '🍊', apple: '🍎', banana: '🍌', pear: '🍐', grapes: '🍇', strawberry: '🍓', blueberry: '🫐',
  raspberry: '🍓', mango: '🥭', pineapple: '🍍', peach: '🍑', melon: '🍉', parsley: '🌿', cilantro: '🌿',
  basil: '🌿', mint: '🌿', dill: '🌿', chives: '🌿', rosemary: '🌿', thyme: '🌿', sage: '🌿',
  chili_pepper: '🌶️', bok_choy: '🥬', sprouts: '🥬', lemongrass: '🌿', savoy_cabbage: '🥬', plum: '🍑',
  cherries: '🍒', kiwi: '🥝', pomegranate: '🍎', lambs_lettuce: '🥬', chanterelles: '🍄', soup_greens: '🥕',
  // bakery
  bread: '🍞', toast_bread: '🍞', baguette: '🥖', bread_rolls: '🥐', burger_buns: '🍔', tortilla: '🌯',
  pita: '🫓', naan: '🫓', puff_pastry: '🥐', pizza_dough: '🍕', shortcrust_pastry: '🥧',
  // meat and fish
  chicken_breast: '🍗', chicken_thigh: '🍗', whole_chicken: '🍗', minced_beef: '🥩', minced_meat: '🥩',
  beef: '🥩', beef_steak: '🥩', pork: '🥩', pork_chop: '🥩', bacon: '🥓', ham: '🍖', sausage: '🌭',
  salami: '🍖', turkey: '🦃', lamb: '🍖', salmon: '🐟', smoked_salmon: '🐟', cod: '🐟', shrimp: '🦐',
  minced_lamb: '🥩', minced_turkey: '🥩', minced_chicken: '🥩', pork_belly: '🥓', veal: '🥩',
  duck_breast: '🦆', sea_bass: '🐟', trout: '🐟', mackerel: '🐟', mussels: '🦪',
  // dairy and eggs
  milk: '🥛', butter: '🧈', margarine: '🧈', egg: '🥚', cream: '🥛', sour_cream: '🥛', creme_fraiche: '🥛',
  yogurt: '🥛', greek_yogurt: '🥛', quark: '🥛', cheese: '🧀', parmesan: '🧀', mozzarella: '🧀', feta: '🧀',
  cheddar: '🧀', gouda: '🧀', emmental: '🧀', cream_cheese: '🧀', mascarpone: '🧀', ricotta: '🧀',
  halloumi: '🧀', goat_cheese: '🧀', buttermilk: '🥛', oat_milk: '🥛', soy_milk: '🥛', almond_milk: '🥛',
  condensed_milk: '🥛', cottage_cheese: '🧀', blue_cheese: '🧀', brie: '🧀', ghee: '🧈',
  // frozen
  peas: '🟢', frozen_berries: '🍓', frozen_fries: '🍟', ice_cream: '🍨',
  fish_fingers: '🐟',
  // pasta and grains
  pasta: '🍝', spaghetti: '🍝', penne: '🍝', lasagne: '🍝', rice: '🍚', basmati: '🍚', couscous: '🍚',
  oats: '🌾', egg_noodles: '🍜', rice_noodles: '🍜', lentils: '🫘', muesli: '🥣', gnocchi: '🥔',
  spaetzle: '🍝', wholewheat_pasta: '🍝', udon: '🍜', soba: '🍜', ramen_noodles: '🍜', wild_rice: '🍚',
  barley: '🌾', millet: '🌾', semolina: '🌾', rice_paper: '🍙',
  // cans and jars
  canned_tomatoes: '🥫', passata: '🍅', tomato_paste: '🍅', coconut_milk: '🥥', chickpeas: '🫘',
  kidney_beans: '🫘', black_beans: '🫘', white_beans: '🫘', sweetcorn: '🌽', tuna: '🐟', olives: '🫒',
  gherkins: '🥒', pesto: '🌿', peanut_butter: '🥜', jam: '🍓', vegetable_broth: '🍲', chicken_broth: '🍲',
  beef_broth: '🍲', sun_dried_tomatoes: '🍅', tomato_sauce: '🍅', baked_beans: '🫘', anchovies: '🐟',
  hazelnut_spread: '🍫', edamame: '🫘',
  // baking
  flour: '🌾', wholemeal_flour: '🌾', sugar: '🍬', brown_sugar: '🍬', powdered_sugar: '🍬', honey: '🍯',
  maple_syrup: '🍁', chocolate: '🍫', cocoa: '🍫', almonds: '🥜', walnuts: '🥜', cashews: '🥜', peanuts: '🥜',
  hazelnuts: '🌰', pecans: '🥜', pistachios: '🥜', coconut_flakes: '🥥', biscuits: '🍪', self_raising_flour: '🌾',
  spelt_flour: '🌾', raisins: '🍇', breadcrumbs: '🍞', pine_nuts: '🥜',
  // spices
  salt: '🧂', black_pepper: '🧂', chili_flakes: '🌶️', cayenne: '🌶️', cinnamon: '🧂', bay_leaf: '🍃',
  // oils and condiments
  olive_oil: '🫒', vegetable_oil: '🫗', sesame_oil: '🫗', coconut_oil: '🥥', soy_sauce: '🍶', mustard: '🌭',
  ketchup: '🍅', mayonnaise: '🥚', hot_sauce: '🌶️', lemon_juice: '🍋', lime_juice: '🍋', mirin: '🍶',
  // drinks
  white_wine: '🍷', red_wine: '🍷', beer: '🍺', orange_juice: '🍊', apple_juice: '🧃', coffee: '☕',
  tea: '🍵', sparkling_water: '💧', sparkling_wine: '🍾',
}

const byId = new Map(CATALOG.map((c) => [c.id, c]))

/** Emoji for a catalog id; falls back to the item's aisle, then to a neutral cart. */
export function itemIcon(itemId: string, aisle?: string): string {
  const specific = ICONS[itemId]
  if (specific) return specific
  const a = (byId.get(itemId)?.aisle ?? aisle) as AisleId | undefined
  return (a && AISLE_ICONS[a]) || NEUTRAL_ICON
}
