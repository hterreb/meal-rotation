// Seven starter recipes that onboarding offers (EN + DE): one dinner for each weekday, sized to the
// default time budgets (spec §7) and spread over several appliances. Pure data; seeding is in src/db/recipes.ts.
import type { Device, Effort, Weekday } from '../db/types'

export interface StarterText {
  title: string
  /** Raw lines as a recipe would print them; the on-device matcher links them at seed time. */
  ingredients: string[]
  steps: string[]
  dishType: string
  mainIngredient: string
  cuisine: string
}

export interface Starter {
  /** Stable key for the onboarding list; not a recipe id. */
  key: string
  weekday: Weekday
  servings: number
  /** Minutes. */
  totalTime: number
  effort: Effort
  device: Device
  en: StarterText
  de: StarterText
}

export const STARTERS: readonly Starter[] = [
  {
    key: 'chickpea-curry',
    weekday: 1,
    servings: 4,
    totalTime: 25,
    effort: 'quick',
    device: 'stove',
    en: {
      title: 'Chickpea and spinach curry',
      ingredients: ['300 g rice', '1 tbsp vegetable oil', '1 onion', '2 cloves garlic', '20 g ginger', '2 tbsp curry paste', '2 tins chickpeas', '400 ml coconut milk', '200 g spinach', '1 lime', 'salt'],
      steps: [
        'Cook the rice as the packet says.',
        'Chop the onion, garlic and ginger. Fry them in the oil for 5 minutes until soft.',
        'Stir in the curry paste and fry for 1 minute.',
        'Drain the chickpeas. Add them with the coconut milk and simmer for 10 minutes.',
        'Stir in the spinach until it wilts. Season with lime juice and salt, and serve with the rice.',
      ],
      dishType: 'curry',
      mainIngredient: 'chickpeas',
      cuisine: 'indian',
    },
    de: {
      title: 'Kichererbsen-Spinat-Curry',
      ingredients: ['300 g Reis', '1 EL Pflanzenöl', '1 Zwiebel', '2 Zehen Knoblauch', '20 g Ingwer', '2 EL Currypaste', '2 Dosen Kichererbsen', '400 ml Kokosmilch', '200 g Spinat', '1 Limette', 'Salz'],
      steps: [
        'Den Reis nach Packungsanweisung kochen.',
        'Zwiebel, Knoblauch und Ingwer hacken und im Öl 5 Minuten weich braten.',
        'Die Currypaste einrühren und 1 Minute mitbraten.',
        'Die Kichererbsen abgießen, mit der Kokosmilch dazugeben und 10 Minuten köcheln lassen.',
        'Den Spinat unterrühren, bis er zusammenfällt. Mit Limettensaft und Salz abschmecken und mit dem Reis servieren.',
      ],
      dishType: 'curry',
      mainIngredient: 'kichererbsen',
      cuisine: 'indisch',
    },
  },
  {
    key: 'airfryer-salmon',
    weekday: 2,
    servings: 4,
    totalTime: 25,
    effort: 'quick',
    device: 'airFryer',
    en: {
      title: 'Air-fryer lemon salmon with couscous',
      ingredients: ['4 salmon fillets', '1 lemon', '2 tbsp olive oil', '1 tsp paprika powder', '250 g couscous', '400 g green beans', 'salt', 'black pepper'],
      steps: [
        'Heat the air fryer to 200 °C.',
        'Rub the salmon with 1 tbsp oil, the paprika, salt and pepper. Slice half the lemon and lay the slices on the fish.',
        'Toss the beans in the rest of the oil and air-fry them for 4 minutes. Add the salmon and air-fry everything for 8 to 10 minutes, until the fish flakes. Work in two rounds if the basket is small.',
        'Meanwhile pour 300 ml boiling water over the couscous, cover it and leave it for 5 minutes. Fluff it with a fork and add the juice of the other lemon half.',
        'Serve the salmon on the couscous with the beans.',
      ],
      dishType: 'fish',
      mainIngredient: 'salmon',
      cuisine: 'mediterranean',
    },
    de: {
      title: 'Zitronenlachs aus dem Airfryer mit Couscous',
      ingredients: ['4 Lachsfilets', '1 Zitrone', '2 EL Olivenöl', '1 TL Paprikapulver', '250 g Couscous', '400 g grüne Bohnen', 'Salz', 'Pfeffer'],
      steps: [
        'Den Airfryer auf 200 °C vorheizen.',
        'Den Lachs mit 1 EL Öl, Paprikapulver, Salz und Pfeffer einreiben. Eine Zitronenhälfte in Scheiben schneiden und auf den Fisch legen.',
        'Die Bohnen im restlichen Öl wenden und 4 Minuten im Airfryer garen. Den Lachs dazugeben und alles 8 bis 10 Minuten garen, bis der Fisch zerfällt. Bei einem kleinen Korb in zwei Runden garen.',
        'Inzwischen 300 ml kochendes Wasser über den Couscous gießen, abdecken und 5 Minuten quellen lassen. Mit einer Gabel auflockern und mit dem Saft der anderen Zitronenhälfte würzen.',
        'Den Lachs auf dem Couscous mit den Bohnen servieren.',
      ],
      dishType: 'fisch',
      mainIngredient: 'lachs',
      cuisine: 'mediterran',
    },
  },
  {
    key: 'tomato-pasta',
    weekday: 3,
    servings: 4,
    totalTime: 20,
    effort: 'quick',
    device: 'stove',
    en: {
      title: 'Creamy tomato pasta',
      ingredients: ['400 g spaghetti', '1 onion', '2 cloves garlic', '2 tbsp olive oil', '500 g passata', '100 ml cream', '50 g parmesan', '1 handful basil', 'salt', 'black pepper'],
      steps: [
        'Cook the spaghetti in salted water as the packet says.',
        'Chop the onion and garlic. Fry them in the oil for 5 minutes until soft.',
        'Add the passata and simmer for 10 minutes. Stir in the cream and season with salt and pepper.',
        'Drain the pasta and keep a cup of its water. Toss the pasta in the sauce and loosen it with a little of the water.',
        'Serve with grated parmesan and torn basil.',
      ],
      dishType: 'pasta',
      mainIngredient: 'pasta',
      cuisine: 'italian',
    },
    de: {
      title: 'Cremige Tomatenpasta',
      ingredients: ['400 g Spaghetti', '1 Zwiebel', '2 Zehen Knoblauch', '2 EL Olivenöl', '500 g passierte Tomaten', '100 ml Sahne', '50 g Parmesan', '1 Handvoll Basilikum', 'Salz', 'Pfeffer'],
      steps: [
        'Die Spaghetti in Salzwasser nach Packungsanweisung kochen.',
        'Zwiebel und Knoblauch hacken und im Öl 5 Minuten weich braten.',
        'Die passierten Tomaten dazugeben und 10 Minuten köcheln lassen. Die Sahne einrühren und mit Salz und Pfeffer abschmecken.',
        'Die Nudeln abgießen und eine Tasse Nudelwasser aufheben. Die Nudeln in der Sauce schwenken und mit etwas Nudelwasser lockern.',
        'Mit geriebenem Parmesan und gezupftem Basilikum servieren.',
      ],
      dishType: 'pasta',
      mainIngredient: 'nudeln',
      cuisine: 'italienisch',
    },
  },
  {
    key: 'chicken-fajitas',
    weekday: 4,
    servings: 4,
    totalTime: 25,
    effort: 'quick',
    device: 'stove',
    en: {
      title: 'Chicken fajita wraps',
      ingredients: ['500 g chicken breast', '2 sweet peppers', '1 onion', '2 tbsp vegetable oil', '2 tsp smoked paprika', '1 tsp cumin', '8 tortilla wraps', '150 g sour cream', '1 lime', '100 g cheddar', 'salt'],
      steps: [
        'Cut the chicken, peppers and onion into thin strips.',
        'Toss the chicken with the smoked paprika, cumin, a pinch of salt and 1 tbsp oil.',
        'Fry the chicken in a hot pan for 6 to 8 minutes until cooked through, then take it out.',
        'Fry the peppers and onion in the rest of the oil for 5 minutes. Return the chicken and squeeze over the lime.',
        'Warm the wraps. Fill them with the chicken, sour cream and grated cheddar.',
      ],
      dishType: 'wraps',
      mainIngredient: 'chicken',
      cuisine: 'mexican',
    },
    de: {
      title: 'Hähnchen-Fajitas',
      ingredients: ['500 g Hähnchenbrust', '2 Paprika', '1 Zwiebel', '2 EL Pflanzenöl', '2 TL geräuchertes Paprikapulver', '1 TL Kreuzkümmel', '8 Tortillas', '150 g saure Sahne', '1 Limette', '100 g Cheddar', 'Salz'],
      steps: [
        'Hähnchen, Paprika und Zwiebel in dünne Streifen schneiden.',
        'Das Hähnchen mit Paprikapulver, Kreuzkümmel, einer Prise Salz und 1 EL Öl mischen.',
        'Das Hähnchen in einer heißen Pfanne 6 bis 8 Minuten durchbraten und herausnehmen.',
        'Paprika und Zwiebel im restlichen Öl 5 Minuten braten. Das Hähnchen zurückgeben und die Limette darüber auspressen.',
        'Die Tortillas erwärmen und mit Hähnchen, saurer Sahne und geriebenem Cheddar füllen.',
      ],
      dishType: 'wraps',
      mainIngredient: 'hähnchen',
      cuisine: 'mexikanisch',
    },
  },
  {
    key: 'sausage-traybake',
    weekday: 5,
    servings: 4,
    totalTime: 45,
    effort: 'normal',
    device: 'oven',
    en: {
      title: 'Sausage and potato tray bake',
      ingredients: ['8 sausages', '800 g potatoes', '2 courgettes', '2 red onions', '250 g cherry tomatoes', '3 tbsp olive oil', '2 sprigs rosemary', 'salt', 'black pepper'],
      steps: [
        'Heat the oven to 220 °C (200 °C fan).',
        'Cut the potatoes into wedges, the courgettes into chunks and the onions into quarters.',
        'Toss the vegetables with the oil, rosemary, salt and pepper on a large baking tray. Roast for 15 minutes.',
        'Add the sausages and the tomatoes. Roast for 25 minutes more, turning the sausages once, until everything is golden.',
      ],
      dishType: 'tray bake',
      mainIngredient: 'sausage',
      cuisine: 'british',
    },
    de: {
      title: 'Bratwurst mit Kartoffeln vom Blech',
      ingredients: ['8 Bratwürste', '800 g Kartoffeln', '2 Zucchini', '2 rote Zwiebeln', '250 g Cherrytomaten', '3 EL Olivenöl', '2 Zweige Rosmarin', 'Salz', 'Pfeffer'],
      steps: [
        'Den Backofen auf 220 °C (Umluft 200 °C) vorheizen.',
        'Die Kartoffeln in Spalten, die Zucchini in Stücke und die Zwiebeln in Viertel schneiden.',
        'Das Gemüse mit Öl, Rosmarin, Salz und Pfeffer auf einem großen Blech mischen und 15 Minuten rösten.',
        'Bratwürste und Tomaten dazugeben und weitere 25 Minuten goldbraun rösten. Die Würste einmal wenden.',
      ],
      dishType: 'blechgericht',
      mainIngredient: 'bratwurst',
      cuisine: 'deutsch',
    },
  },
  {
    key: 'slow-cooker-chili',
    weekday: 6,
    servings: 4,
    totalTime: 380,
    effort: 'slow',
    device: 'slowCooker',
    en: {
      title: 'Slow-cooker chilli con carne',
      ingredients: ['500 g minced beef', '1 tbsp vegetable oil', '1 onion', '2 cloves garlic', '1 sweet pepper', '2 tsp cumin', '2 tsp paprika powder', '1 tsp chilli flakes', '2 tbsp tomato purée', '2 tins chopped tomatoes', '1 tin kidney beans', '300 g rice', '150 g sour cream', 'salt'],
      steps: [
        'Brown the beef in the oil in a hot pan for 5 minutes.',
        'Chop the onion, garlic and pepper. Put them in the slow cooker with the beef, the spices, the tomato purée and the tomatoes, and stir.',
        'Cook on low for 6 hours. Drain the beans and stir them in for the last 30 minutes. Season with salt.',
        'Cook the rice as the packet says. Serve the chilli on the rice with a spoon of sour cream.',
      ],
      dishType: 'chilli',
      mainIngredient: 'beef',
      cuisine: 'tex-mex',
    },
    de: {
      title: 'Chili con Carne aus dem Slow Cooker',
      ingredients: ['500 g Rinderhackfleisch', '1 EL Pflanzenöl', '1 Zwiebel', '2 Zehen Knoblauch', '1 Paprika', '2 TL Kreuzkümmel', '2 TL Paprikapulver', '1 TL Chiliflocken', '2 EL Tomatenmark', '2 Dosen gehackte Tomaten', '1 Dose Kidneybohnen', '300 g Reis', '150 g saure Sahne', 'Salz'],
      steps: [
        'Das Hackfleisch im Öl in einer heißen Pfanne 5 Minuten anbraten.',
        'Zwiebel, Knoblauch und Paprika hacken. Mit dem Hackfleisch, den Gewürzen, dem Tomatenmark und den Tomaten in den Slow Cooker geben und umrühren.',
        'Auf niedriger Stufe 6 Stunden garen. Die Bohnen abgießen und für die letzten 30 Minuten unterrühren. Mit Salz abschmecken.',
        'Den Reis nach Packungsanweisung kochen. Das Chili auf dem Reis mit einem Klecks saurer Sahne servieren.',
      ],
      dishType: 'chili',
      mainIngredient: 'rinderhack',
      cuisine: 'tex-mex',
    },
  },
  {
    key: 'roast-chicken',
    weekday: 7,
    servings: 4,
    totalTime: 105,
    effort: 'slow',
    device: 'oven',
    en: {
      title: 'Lemon roast chicken with vegetables',
      ingredients: ['1 whole chicken, about 1.5 kg', '1 kg potatoes', '4 carrots', '1 lemon', '6 cloves garlic', '4 sprigs thyme', '3 tbsp olive oil', '30 g butter', 'salt', 'black pepper'],
      steps: [
        'Heat the oven to 200 °C (180 °C fan). Take the chicken out of the fridge 30 minutes before.',
        'Cut the potatoes and carrots into chunks. Toss them with the oil, salt and pepper in a roasting tin.',
        'Halve the lemon and put it inside the chicken with the garlic and half the thyme. Rub the skin with the butter, salt, pepper and the rest of the thyme.',
        'Set the chicken on the vegetables and roast for about 1 hour 20 minutes, until the juices run clear at the thickest part of the thigh.',
        'Rest the chicken under foil for 10 minutes, then carve it and serve it with the vegetables.',
      ],
      dishType: 'roast',
      mainIngredient: 'chicken',
      cuisine: 'european',
    },
    de: {
      title: 'Zitronen-Brathähnchen mit Ofengemüse',
      ingredients: ['1 Brathähnchen, ca. 1,5 kg', '1 kg Kartoffeln', '4 Karotten', '1 Zitrone', '6 Zehen Knoblauch', '4 Zweige Thymian', '3 EL Olivenöl', '30 g Butter', 'Salz', 'Pfeffer'],
      steps: [
        'Den Backofen auf 200 °C (Umluft 180 °C) vorheizen. Das Hähnchen 30 Minuten vorher aus dem Kühlschrank nehmen.',
        'Kartoffeln und Karotten in Stücke schneiden und mit dem Öl, Salz und Pfeffer in einem Bräter mischen.',
        'Die Zitrone halbieren und mit dem Knoblauch und dem halben Thymian in das Hähnchen stecken. Die Haut mit Butter, Salz, Pfeffer und dem restlichen Thymian einreiben.',
        'Das Hähnchen auf das Gemüse setzen und etwa 1 Stunde 20 Minuten braten, bis an der dicksten Stelle der Keule klarer Saft austritt.',
        'Das Hähnchen 10 Minuten unter Alufolie ruhen lassen, dann zerteilen und mit dem Gemüse servieren.',
      ],
      dishType: 'braten',
      mainIngredient: 'hähnchen',
      cuisine: 'europäisch',
    },
  },
]
