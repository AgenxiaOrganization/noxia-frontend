export interface PosFormula {
  id: number
  name: string
  unitsSold: number
  price: number
}

/** Choix proposé pour un plat composé (ex. « Accompagnement » : alloco, frites…). */
export interface PosOptionGroup {
  id: number
  name: string
  minChoices: number
  maxChoices: number
  options: { id: number; name: string; extraPrice: number }[]
}

export interface Product {
  id: number
  name: string
  category: string
  price: number
  /** false = sans stock propre (service, plat composé). */
  tracksStock: boolean
  /** Peut être négatif après une vente hors ligne. */
  stock: number
  unit: string
  subCategory?: string
  unitsPerPackage?: number
  photo?: string | null
  /** Formules actives seulement (ex: "Pack 3" = 3 unités à prix fixe). */
  formulas?: PosFormula[]
  kind?: 'simple' | 'element' | 'compose'
  /** Plat composé : choix à faire à la vente. */
  optionGroups?: PosOptionGroup[]
}

export interface CartItem {
  productId: number
  /** null = vente à l'unité ; sinon `qty` est le nombre de formules. */
  formulaId: number | null
  qty: number
  /** Plat composé : options choisies (deux plats aux accompagnements différents = deux lignes). */
  optionIds?: number[]
}

export const cartKey = (item: Pick<CartItem, 'productId' | 'formulaId' | 'optionIds'>) =>
  `${item.productId}-${item.formulaId ?? 'u'}${item.optionIds?.length ? `-o${[...item.optionIds].sort((a, b) => a - b).join('.')}` : ''}`

/** Options choisies d'une ligne, avec leur supplément. */
export const chosenOptions = (product: Product | undefined, optionIds: number[] | undefined) =>
  (product?.optionGroups ?? []).flatMap(g => g.options).filter(o => optionIds?.includes(o.id))
