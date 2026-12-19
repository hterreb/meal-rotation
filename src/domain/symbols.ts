// Per-item symbols (pantry symbols spec §2): app catalog item id -> symbol id in src/assets/symbols/symbols.json.
// Rules: "no match, no guess" (an item without a row of its own stays unmapped and shows its first letter);
// two catalog items share a symbol only when both are names in that one row (soy_milk and almond_milk in
// dairy-plant-drink, rice and basmati in grain-rice) or one is a variant without a row of its own, which falls
// back to its base item (smoked_paprika, dried_thyme, and sea_bass and mackerel as whole fish). Generic
// catalog items (pasta, cheese, pork, yeast, vanilla, chocolate, broths ...) have a row of their own.
// Every food and drink catalog item is mapped. The home-* symbols have no catalog item yet (household items are undecided).
export const SYMBOL_BY_ITEM: Readonly<Record<string, string>> = {
  // fruit and vegetables
  tomato: 'veg-tomato', cherry_tomato: 'veg-cherry-tomato', cucumber: 'veg-cucumber', bell_pepper: 'veg-pepper',
  zucchini: 'veg-courgette', eggplant: 'veg-aubergine', carrot: 'veg-carrot', onion: 'veg-onion',
  spring_onion: 'veg-spring-onion', shallot: 'veg-shallot', garlic: 'veg-garlic', ginger: 'veg-ginger',
  potato: 'veg-potato', sweet_potato: 'veg-sweet-potato', broccoli: 'veg-broccoli', cauliflower: 'veg-cauliflower',
  spinach: 'veg-spinach', lettuce: 'veg-lettuce', arugula: 'veg-rocket', kale: 'veg-kale',
  white_cabbage: 'veg-white-cabbage', red_cabbage: 'veg-red-cabbage', leek: 'veg-leek', celery: 'veg-celery',
  celeriac: 'veg-celeriac', fennel: 'veg-fennel', mushroom: 'veg-mushroom', green_beans: 'veg-green-beans',
  asparagus: 'veg-asparagus', beetroot: 'veg-beetroot', radish: 'veg-radish', pumpkin: 'veg-pumpkin',
  butternut_squash: 'veg-butternut', avocado: 'veg-avocado', chili_pepper: 'veg-chilli', kohlrabi: 'veg-kohlrabi',
  parsnip: 'veg-parsnip', bok_choy: 'veg-pak-choi', sprouts: 'veg-brussels-sprouts', beansprouts: 'veg-sprouts',
  savoy_cabbage: 'veg-savoy-cabbage', lambs_lettuce: 'veg-lambs-lettuce',
  lemon: 'fruit-lemon', lime: 'fruit-lime', orange: 'fruit-orange', apple: 'fruit-apple', banana: 'fruit-banana',
  pear: 'fruit-pear', grapes: 'fruit-grapes', strawberry: 'fruit-strawberry', blueberry: 'fruit-blueberry',
  raspberry: 'fruit-raspberry', mango: 'fruit-mango', pineapple: 'fruit-pineapple', peach: 'fruit-peach',
  melon: 'fruit-melon', plum: 'fruit-plum', cherries: 'fruit-cherry', kiwi: 'fruit-kiwi',
  pomegranate: 'fruit-pomegranate', rhubarb: 'fruit-rhubarb',
  parsley: 'herb-parsley', cilantro: 'herb-coriander', basil: 'herb-basil', mint: 'herb-mint', dill: 'herb-dill',
  chives: 'herb-chives', rosemary: 'herb-rosemary', thyme: 'herb-thyme', dried_thyme: 'herb-thyme', sage: 'herb-sage', lemongrass: 'herb-lemongrass',
  // bakery and chilled dough
  bread: 'bread-loaf', toast_bread: 'bread-sliced', baguette: 'bread-baguette', bread_rolls: 'bread-rolls',
  burger_buns: 'bread-burger-buns', tortilla: 'bread-wraps', pita: 'bread-flatbread', naan: 'bread-naan',
  puff_pastry: 'chill-puff-pastry', pizza_dough: 'chill-pizza-dough', shortcrust_pastry: 'chill-shortcrust',
  // meat and fish
  chicken_breast: 'meat-chicken-breast', chicken_thigh: 'meat-chicken-thighs', whole_chicken: 'meat-whole-chicken',
  minced_beef: 'meat-beef-mince', minced_meat: 'meat-mixed-mince', beef: 'meat-stewing-beef', beef_steak: 'meat-steak',
  pork_chop: 'meat-pork-chop', bacon: 'meat-bacon', ham: 'meat-ham', sausage: 'meat-sausages', salami: 'meat-salami',
  turkey: 'meat-turkey', lamb: 'meat-lamb',
  salmon: 'fish-salmon', smoked_salmon: 'fish-smoked-salmon', cod: 'fish-white-fish', shrimp: 'fish-prawns',
  trout: 'fish-whole', sea_bass: 'fish-whole', mackerel: 'fish-whole', mussels: 'fish-mussels',
  // dairy and eggs
  milk: 'dairy-milk', butter: 'dairy-butter', margarine: 'dairy-margarine', egg: 'dairy-eggs', cream: 'dairy-cream',
  sour_cream: 'dairy-sour-cream', creme_fraiche: 'dairy-creme-fraiche', yogurt: 'dairy-yoghurt',
  greek_yogurt: 'dairy-greek-yoghurt', quark: 'dairy-quark', buttermilk: 'dairy-buttermilk',
  oat_milk: 'dairy-oat-drink', soy_milk: 'dairy-plant-drink', almond_milk: 'dairy-plant-drink',
  condensed_milk: 'tin-condensed-milk', tofu: 'chill-tofu',
  parmesan: 'cheese-parmesan', mozzarella: 'cheese-mozzarella', feta: 'cheese-feta', cheddar: 'cheese-cheddar',
  gouda: 'cheese-gouda', emmental: 'cheese-emmental', cream_cheese: 'cheese-cream-cheese',
  mascarpone: 'cheese-mascarpone', ricotta: 'cheese-ricotta', halloumi: 'cheese-halloumi', goat_cheese: 'cheese-goat',
  cottage_cheese: 'cheese-cottage', blue_cheese: 'cheese-blue', brie: 'cheese-camembert',
  // frozen
  peas: 'frozen-peas', frozen_spinach: 'frozen-spinach', frozen_berries: 'frozen-berries',
  frozen_vegetables: 'frozen-veg-mix', frozen_fries: 'frozen-chips', ice_cream: 'frozen-ice-cream',
  fish_fingers: 'frozen-fish-fingers',
  // pasta, rice, grains
  spaghetti: 'grain-spaghetti', penne: 'grain-penne', lasagne: 'grain-lasagne', rice: 'grain-rice', basmati: 'grain-rice',
  couscous: 'grain-couscous', quinoa: 'grain-quinoa', oats: 'brek-oats', bulgur: 'grain-bulgur',
  egg_noodles: 'grain-egg-noodles', rice_noodles: 'grain-rice-noodles', lentils: 'grain-lentils',
  polenta: 'grain-polenta', muesli: 'brek-muesli', gnocchi: 'chill-gnocchi', spaetzle: 'chill-spaetzle',
  barley: 'grain-barley', semolina: 'grain-semolina',
  // cans and jars
  canned_tomatoes: 'tin-chopped-tomatoes', passata: 'tin-passata', tomato_paste: 'tin-tomato-puree',
  coconut_milk: 'tin-coconut-milk', chickpeas: 'tin-chickpeas', kidney_beans: 'tin-kidney-beans',
  white_beans: 'tin-white-beans', sweetcorn: 'tin-sweetcorn', tuna: 'tin-tuna', olives: 'tin-olives',
  capers: 'tin-capers', gherkins: 'tin-gherkins', pesto: 'tin-pesto', curry_paste: 'tin-curry-paste',
  sun_dried_tomatoes: 'tin-sun-dried-tomatoes', sauerkraut: 'tin-sauerkraut', hummus: 'chill-houmous',
  tomato_sauce: 'tin-pasta-sauce', baked_beans: 'tin-baked-beans', anchovies: 'tin-anchovies',
  tahini: 'sauce-tahini', peanut_butter: 'brek-peanut-butter', jam: 'brek-jam', hazelnut_spread: 'brek-chocolate-spread',
  vegetable_broth: 'spice-stock-powder',
  // baking, nuts, sweet
  flour: 'bake-flour', wholemeal_flour: 'bake-wholemeal-flour', self_raising_flour: 'bake-self-raising-flour',
  spelt_flour: 'bake-spelt-flour', sugar: 'bake-sugar', brown_sugar: 'bake-brown-sugar', powdered_sugar: 'bake-icing-sugar',
  baking_powder: 'bake-baking-powder', baking_soda: 'bake-bicarbonate', cornstarch: 'bake-cornflour', cocoa: 'bake-cocoa',
  coconut_flakes: 'bake-desiccated-coconut', breadcrumbs: 'bake-breadcrumbs', gelatine: 'bake-gelatine',
  marzipan: 'bake-marzipan', custard_powder: 'bake-custard-powder',
  honey: 'brek-honey', maple_syrup: 'brek-maple-syrup', golden_syrup: 'brek-golden-syrup', biscuits: 'snack-biscuits',
  almonds: 'nut-almonds', walnuts: 'nut-walnuts', cashews: 'nut-cashews', peanuts: 'nut-peanuts',
  hazelnuts: 'nut-hazelnuts', pine_nuts: 'nut-pine-nuts', pistachios: 'nut-pistachios', sesame: 'nut-sesame',
  sunflower_seeds: 'nut-sunflower-seeds', raisins: 'nut-raisins', dried_apricots: 'nut-dried-apricots', dates: 'nut-dates',
  // spices
  salt: 'spice-salt', black_pepper: 'spice-pepper', paprika_powder: 'spice-paprika', smoked_paprika: 'spice-paprika', chili_flakes: 'spice-chilli-flakes',
  cayenne: 'spice-cayenne', cumin: 'spice-cumin', ground_coriander: 'spice-coriander', turmeric: 'spice-turmeric',
  cinnamon: 'spice-cinnamon', nutmeg: 'spice-nutmeg', oregano: 'spice-oregano', bay_leaf: 'spice-bay',
  curry_powder: 'spice-curry', garam_masala: 'spice-garam-masala', garlic_powder: 'spice-garlic-granules',
  italian_herbs: 'spice-mixed-herbs', cardamom: 'spice-cardamom', caraway: 'spice-caraway', ground_ginger: 'spice-ginger',
  cloves: 'spice-cloves', marjoram: 'spice-marjoram',
  // oils, vinegar, sauces
  olive_oil: 'sauce-olive-oil', vegetable_oil: 'sauce-sunflower-oil', sesame_oil: 'sauce-sesame-oil',
  coconut_oil: 'sauce-coconut-oil', vinegar: 'sauce-vinegar', balsamic: 'sauce-balsamic', soy_sauce: 'sauce-soy',
  mustard: 'sauce-mustard', ketchup: 'sauce-ketchup', mayonnaise: 'sauce-mayonnaise', worcestershire: 'sauce-worcestershire',
  hot_sauce: 'sauce-hot', lemon_juice: 'sauce-lemon-juice', fish_sauce: 'sauce-fish-sauce', oyster_sauce: 'sauce-oyster',
  sweet_chili_sauce: 'sauce-sweet-chilli', bbq_sauce: 'sauce-bbq', horseradish: 'sauce-horseradish',
  // drinks
  white_wine: 'drink-white-wine', red_wine: 'drink-red-wine', beer: 'drink-beer', orange_juice: 'drink-orange-juice',
  apple_juice: 'drink-apple-juice', coffee: 'drink-coffee', tea: 'drink-tea', sparkling_water: 'drink-sparkling-water',
  sparkling_wine: 'drink-sparkling-wine',
  // one symbol per item: items added so every food symbol has an app item
  // fruit and vegetables
  red_onion: 'veg-red-onion', swede: 'veg-swede', pointed_cabbage: 'veg-pointed-cabbage',
  chinese_cabbage: 'veg-chinese-cabbage', chard: 'veg-chard', iceberg_lettuce: 'veg-iceberg',
  salad_mix: 'veg-salad-mix', fresh_peas: 'veg-peas', sugar_snap_peas: 'veg-sugar-snap',
  corn_on_the_cob: 'veg-sweetcorn', mandarin: 'fruit-mandarin', grapefruit: 'fruit-grapefruit',
  blackberry: 'fruit-blackberry', redcurrant: 'fruit-redcurrant', nectarine: 'fruit-nectarine',
  apricot: 'fruit-apricot', watermelon: 'fruit-watermelon', fig: 'fruit-fig', persimmon: 'fruit-persimmon',
  passion_fruit: 'fruit-passion-fruit', coconut: 'fruit-coconut',
  // bakery
  wholemeal_bread: 'bread-wholemeal', rye_bread: 'bread-rye', pretzel: 'bread-pretzel',
  croissants: 'bread-croissant', crispbread: 'bread-crispbread', bagels: 'bread-bagel', crumpets: 'bread-crumpets',
  rusks: 'bread-rusks', part_baked_rolls: 'bread-part-baked', cake: 'bread-cake',
  // meat and fish
  roasting_joint: 'meat-roast', schnitzel: 'meat-schnitzel', pork_fillet: 'meat-pork-fillet',
  frankfurters: 'meat-frankfurters', bacon_lardons: 'meat-lardons', cured_ham: 'meat-cured-ham',
  chorizo: 'meat-chorizo', cold_cuts: 'meat-cold-cuts', liver_sausage: 'meat-liver-sausage',
  burger_patties: 'meat-burger', meatballs: 'meat-meatballs', herring: 'fish-herring',
  smoked_mackerel: 'fish-smoked-mackerel',
  // dairy, eggs and chilled
  whipping_cream: 'dairy-whipping-cream', fruit_yogurt: 'dairy-fruit-yoghurt', skyr: 'dairy-skyr',
  kefir: 'dairy-kefir', custard: 'dairy-custard', gruyere: 'cheese-mountain', grated_cheese: 'cheese-grated',
  sliced_cheese: 'cheese-sliced', plant_mince: 'chill-plant-mince', veggie_burgers: 'chill-veggie-burger',
  // frozen
  hash_browns: 'frozen-roesti', frozen_pizza: 'frozen-pizza', frozen_fish: 'frozen-fish',
  frozen_prawns: 'frozen-prawns', chicken_nuggets: 'frozen-chicken-nuggets', frozen_herbs: 'frozen-herbs',
  ice_lollies: 'frozen-ice-lollies', ice_cubes: 'frozen-ice-cubes',
  // pasta, rice, grains, cereal
  fresh_pasta: 'chill-fresh-pasta', filled_pasta: 'chill-filled-pasta', fusilli: 'grain-fusilli',
  tagliatelle: 'grain-tagliatelle', instant_noodles: 'grain-instant-noodles', risotto_rice: 'grain-risotto-rice',
  brown_rice: 'grain-brown-rice', pudding_rice: 'grain-pudding-rice', red_lentils: 'grain-red-lentils',
  dried_beans: 'grain-dried-beans', dried_chickpeas: 'grain-dried-chickpeas', instant_mash: 'grain-instant-mash',
  dumpling_mix: 'grain-dumpling-mix', granola: 'brek-granola', cornflakes: 'brek-cornflakes',
  wheat_biscuits: 'brek-wheat-biscuits',
  // cans, jars, stocks
  sardines: 'tin-sardines', jarred_red_cabbage: 'tin-red-cabbage', pickled_beetroot: 'tin-beetroot',
  tinned_fruit: 'tin-fruit', apple_sauce: 'tin-apple-sauce', tinned_soup: 'tin-soup',
  stock_cubes: 'spice-stock-cubes', liquid_stock: 'spice-liquid-stock', marmalade: 'brek-marmalade',
  yeast_extract: 'brek-yeast-extract',
  // baking, nuts, snacks and sweet
  bread_flour: 'bake-bread-flour', rye_flour: 'bake-rye-flour', vanilla_sugar: 'bake-vanilla-sugar',
  dried_yeast: 'bake-dried-yeast', fresh_yeast: 'bake-fresh-yeast', vanilla_extract: 'bake-vanilla-extract',
  cooking_chocolate: 'bake-cooking-chocolate', chocolate_chips: 'bake-chocolate-chips',
  ground_almonds: 'bake-ground-almonds', jam_sugar: 'bake-jam-sugar', mixed_nuts: 'nut-mixed',
  pumpkin_seeds: 'nut-pumpkin-seeds', chia_seeds: 'nut-chia', linseed: 'nut-linseed',
  dried_cranberries: 'nut-dried-cranberries', prunes: 'nut-prunes', crisps: 'snack-crisps',
  tortilla_chips: 'snack-tortilla-chips', popcorn: 'snack-popcorn', pretzel_sticks: 'snack-pretzel-sticks',
  crackers: 'snack-crackers', rice_cakes: 'snack-rice-cakes',
  sweets: 'snack-sweets', cereal_bars: 'snack-cereal-bars',
  // spices and mixes
  gravy: 'spice-gravy', seasoning_mix: 'spice-seasoning-mix',
  // oils, vinegar, sauces
  rapeseed_oil: 'sauce-rapeseed-oil', cider_vinegar: 'sauce-cider-vinegar', tartare_sauce: 'sauce-tartare',
  salad_dressing: 'sauce-dressing', liquid_seasoning: 'sauce-liquid-seasoning',
  // drinks
  still_water: 'drink-water', apple_spritzer: 'drink-apple-spritzer', fruit_cordial: 'drink-squash',
  smoothie: 'drink-smoothie', cola: 'drink-cola', lemonade: 'drink-lemonade', energy_drink: 'drink-energy',
  instant_coffee: 'drink-instant-coffee', coffee_pods: 'drink-coffee-pods', herbal_tea: 'drink-herbal-tea',
  green_tea: 'drink-green-tea', hot_chocolate: 'drink-hot-chocolate', cider: 'drink-cider', spirits: 'drink-spirits',
  // items for the later symbol rows (basket check, Austria and Switzerland) and the generic items
  curry_leaves: 'herb-curry-leaves', kaffir_lime_leaves: 'herb-kaffir-lime-leaves', chanterelles: 'veg-chanterelles',
  soup_greens: 'veg-soup-greens', pork: 'meat-pork', minced_lamb: 'meat-lamb-mince',
  minced_turkey: 'meat-poultry-mince', minced_chicken: 'meat-poultry-mince', pork_belly: 'meat-pork-belly',
  veal: 'meat-veal', duck_breast: 'meat-duck-breast', cheese: 'cheese-block', ghee: 'dairy-ghee',
  edamame: 'frozen-edamame', pasta: 'grain-pasta', wholewheat_pasta: 'grain-wholewheat-pasta', udon: 'grain-udon',
  soba: 'grain-soba', ramen_noodles: 'grain-ramen', wild_rice: 'grain-wild-rice', millet: 'grain-millet',
  rice_paper: 'grain-rice-paper', black_beans: 'grain-black-beans', chicken_broth: 'spice-chicken-broth',
  beef_broth: 'spice-beef-broth', artichoke_hearts: 'tin-artichoke-hearts', yeast: 'bake-yeast',
  vanilla: 'bake-vanilla', chocolate: 'snack-chocolate', pecans: 'nut-pecans', poppy_seeds: 'nut-poppy-seeds',
  agave_syrup: 'brek-agave-syrup', star_anise: 'spice-star-anise', saffron: 'spice-saffron',
  fennel_seeds: 'spice-fennel-seeds', mustard_seeds: 'spice-mustard-seeds', allspice: 'spice-allspice',
  sumac: 'spice-sumac', zaatar: 'spice-zaatar', hoisin_sauce: 'sauce-hoisin', teriyaki_sauce: 'sauce-teriyaki',
  mirin: 'sauce-mirin', miso: 'sauce-miso', gochujang: 'sauce-gochujang', harissa: 'sauce-harissa',
  lime_juice: 'sauce-lime-juice', turnip: 'veg-turnip', chicory: 'veg-chicory', artichoke: 'veg-artichoke',
  muffins: 'bread-muffin', doughnuts: 'bread-doughnut', danish_pastries: 'bread-danish',
  pizza_base: 'bread-pizza-base', chilled_dessert: 'dairy-dessert', milkshake: 'dairy-milkshake',
  chicken_wings: 'meat-chicken-wings', spare_ribs: 'meat-spare-ribs', squid: 'fish-squid',
  crab_sticks: 'fish-crab-sticks', ready_meal: 'chill-ready-meal', sandwich: 'chill-sandwich',
  savoury_pie: 'chill-pie', deli_salad: 'chill-potato-salad', microwave_rice: 'grain-microwave-rice',
  sprinkles: 'bake-sprinkles', cake_mix: 'bake-cake-mix', sweetener: 'bake-sweetener',
  sugar_cubes: 'bake-sugar-cubes', tinned_vegetables: 'tin-vegetables', tinned_mackerel: 'tin-mackerel',
  sour_cherries: 'tin-sour-cherries', roasted_peppers: 'tin-roasted-peppers', salsa: 'tin-salsa',
  baby_food: 'tin-baby-food', oil_spray: 'sauce-oil-spray', cooking_sauce: 'sauce-cooking-sauce',
  lemon_curd: 'brek-lemon-curd', chestnuts: 'nut-chestnuts', dried_figs: 'nut-dried-figs',
  chewing_gum: 'snack-chewing-gum', pralines: 'snack-pralines', liquorice: 'snack-liquorice',
  peanut_puffs: 'snack-peanut-puffs', garlic_bread: 'frozen-garlic-bread', frozen_ready_meal: 'frozen-ready-meal',
  iced_tea: 'drink-iced-tea', tonic_water: 'drink-tonic', rose_wine: 'drink-rose-wine', liqueur: 'drink-liqueur',
  fortified_wine: 'drink-fortified-wine', sports_drink: 'drink-sports', butterzopf: 'atch-butterzopf',
  nussgipfel: 'atch-nussgipfel', birnbrot: 'atch-birnbrot', landjaeger: 'atch-landjaeger', cervelat: 'atch-cervelat',
  kaesekrainer: 'atch-kaesekrainer', buendnerfleisch: 'atch-buendnerfleisch', tete_de_moine: 'atch-tete-de-moine',
  appenzeller: 'atch-appenzeller', raclette_cheese: 'atch-raclette', fondue_mix: 'atch-fondue-mix',
  liptauer: 'atch-liptauer', pumpkin_seed_oil: 'atch-pumpkin-seed-oil', birchermuesli: 'atch-birchermuesli',
  powidl: 'atch-powidl', mozartkugeln: 'atch-mozartkugeln',
}

/** The symbol id for a catalog item, or undefined (custom items and items without a row of their own). */
export function symbolFor(itemId: string): string | undefined {
  return SYMBOL_BY_ITEM[itemId]
}
