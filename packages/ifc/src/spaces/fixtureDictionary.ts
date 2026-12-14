import { normalize } from './references'

// Expressions match complete words after accent, case and separator normalization.
// Specific families precede generic terms. A single object contributes only once.
export const fixtureDictionary = {
  sofa: {
    use: 'living',
    weight: 4,
    keywords: /\b(sofas?|couch|settee|loveseat|love seat|canape)\b/,
  },
  double: {
    use: 'bedroom',
    weight: 10,
    keywords:
      /^(?=.*\b(cama|bed|colchao|mattress)\b).*\b(casal|queen|king|double|matrimonial)\b/,
  },
  single: {
    use: 'bedroom',
    weight: 10,
    keywords:
      /\b(beliche|bicama|treliche|bunk bed|trundle bed)\b|^(?=.*\b(cama|bed|colchao|mattress)\b).*\b(solteiro|single|twin|infantil)\b/,
  },
  bed: {
    use: 'bedroom',
    weight: 10,
    keywords: /\b(camas?|beds?|berco|crib|cot|colchao|mattress)\b/,
  },
  wardrobe: {
    use: 'bedroom',
    weight: 2,
    keywords: /\b(guarda roupas?|roupeiro|wardrobe)\b/,
  },
  bath: {
    use: 'bathroom',
    weight: 10,
    keywords:
      /\b(vaso sanitario|bacia sanitaria|sanita|toilet|water closet|wc|mictorio|urinal|bide|bidet|chuveiro|ducha|shower|banheira|bathtub|bath tub)\b/,
  },
  basin: {
    use: 'bathroom',
    weight: 2,
    keywords:
      /\b(lavatorio|pia (de |do )?banheiro|wash basin|washbasin|bathroom sink)\b/,
  },
  kitchen: {
    use: 'kitchen',
    weight: 7,
    keywords:
      /\b(fogao|cooktop|cook top|stove|hob|kitchenette|kitchen sink|pia (da |de )?cozinha)\b/,
  },
  fridge: {
    use: 'kitchen',
    weight: 3,
    keywords: /\b(geladeira|refrigerador|fridge|refrigerator|freezer)\b/,
  },
  dishwasher: {
    use: 'kitchen',
    weight: 3,
    keywords:
      /\b(lava(dora)? (de )?loucas?|maquina de lavar loucas?|dishwasher|dish washer)\b/,
  },
  oven: {
    use: 'kitchen',
    weight: 3,
    keywords: /\b(forno|micro ondas|microondas|microwave|oven)\b/,
  },
  dining: {
    use: 'living',
    weight: 4,
    keywords: /\b(mesa (de )?(jantar|refeicoes)|dining (room )?table)\b/,
  },
  television: {
    use: 'living',
    weight: 1,
    keywords: /\b(tv|televisao|televisor|television)\b/,
  },
  washer: {
    use: 'laundry',
    weight: 6,
    keywords:
      /\b(lavadora|lava e seca|maquina (de )?lavar( roupas?)?|washing machine|clothes washer|tanque (de )?(lavar|roupas?)|laundry sink|secadora|clothes dryer)\b/,
  },
  car: {
    use: 'garage',
    weight: 10,
    keywords: /\b(automovel|carro|car|automobile|veiculo|vehicle)\b/,
  },
  desk: {
    use: 'office',
    weight: 3,
    keywords:
      /\b(escrivaninha|mesa (de )?(escritorio|trabalho|estudo)|writing desk|office desk|computer desk)\b/,
  },
  officeChair: {
    use: 'office',
    weight: 2,
    keywords:
      /\b(cadeira (de )?(escritorio|giratoria)|office chair|task chair)\b/,
  },
} as const

export type FixtureKind = keyof typeof fixtureDictionary
export type RoomUse = (typeof fixtureDictionary)[FixtureKind]['use']
const kinds = Object.keys(fixtureDictionary) as FixtureKind[]

export function fixtureKind(text: string): FixtureKind | undefined {
  // IFC families often contain prefixes, type sizes and an instance suffix,
  // e.g. "M_Sofá2:3 lugares", "BunkBed_01" or "Cama-Padrão:Casal".
  const words = normalize(text.replace(/([a-zà-ÿ])([A-Z])/g, '$1 $2'))
    .replace(/[^a-z]+/g, ' ')
    .trim()
  if (
    /\b(mesa (de )?cabeceira|bedside|bed side|nightstand|pe da cama|roupa de cama|toilet paper|papel higienico|porta toalha|tanque de agua|elevator car)\b/.test(
      words,
    )
  )
    return
  return kinds.find((kind) => fixtureDictionary[kind].keywords.test(words))
}
