'use client'

import { useEffect, useState } from 'react'
import { ChefHat, ImagePlus, Layers, Package, Plus, Search, Sparkles, X } from 'lucide-react'
import type { Supplier } from '@/lib/api/inventory'
import type { DishOptionGroup, ProductKind } from '@/lib/api/catalog'
import DishCompositionEditor, { type DishCandidate, type DishComponentRow } from './DishCompositionEditor'
import { NumberInput } from '@/components/ui/NumberInput'

export interface ProductFormCategory {
  id: number
  name: string
  type: 'boisson' | 'nourriture' | 'service'
  /** Catégorie principale, si c'est une sous-catégorie. */
  parent?: number | null
  characteristics?: { id: number; name: string; attributes: Record<string, string> }[]
}

export interface ProductFormValue {
  id: number
  name: string
  category: string
  categoryId?: number
  subCategory: string
  pricePerUnit: number
  cratePrice?: number | string | null
  unitsPerPackage: number
  stock: number
  unit?: string
  supplierId?: number | null
  minStock?: number
  characteristics?: Record<string, string>
  photo?: string | null
  kind?: ProductKind
  components?: { component: number; quantity: string }[]
  optionGroups?: DishOptionGroup[]
}

/** Sorte proposée par défaut pour un article Nourriture, d'après le nom de sa sous-catégorie. */
export function suggestFoodKind(categoryName: string | undefined): ProductKind {
  const name = (categoryName || '').toLowerCase()
  if (/accompagn|garnitur|sauce|suppl|extra|légume|legume/.test(name)) return 'element'
  if (/plat|grillad|braise|braisé|menu|repas|formule/.test(name)) return 'compose'
  return 'simple'
}

/** Construit le payload attendu par POST/PUT /catalog/products/, à partir du formulaire. */
export function buildProductApiPayload(formData: FormState, categories: ProductFormCategory[], product: ProductFormValue | null = null) {
  const categoryType = categories.find(c => c.id === formData.categoryId)?.type
  const isService = categoryType === 'service' || formData.category?.toLowerCase().includes('service')

  const isFood = categoryType === 'nourriture'
  const kind: ProductKind = isFood ? formData.kind : 'simple'
  const isDish = kind === 'compose'

  let unitVal: 'unite' | 'bouteille' | 'casier' | 'plat' | 'portion' | 'service' = 'unite'
  if (isService) {
    unitVal = 'service'
  } else if (isFood) {
    unitVal = kind === 'compose' ? 'plat' : kind === 'element' ? 'portion' : 'unite'
  } else if (formData.unit && ['unite', 'bouteille', 'casier', 'plat', 'portion', 'service'].includes(formData.unit)) {
    unitVal = formData.unit as any
  }

  // Avec une sous-catégorie, le nom est facultatif : la sous-catégorie (« baron ») sert alors de nom.
  const chosen = categories.find(c => c.id === formData.categoryId)
  const name = formData.name.trim() || (chosen?.parent ? chosen.name : '')

  // Stock laissé tel quel dans le formulaire : on ne l'envoie pas. Sinon changer un nom ou un
  // prix arrondirait le stock au casier entier, et effacerait les ventes faites entre-temps.
  const before = product && initialFormState(product, categories)
  const stockUntouched = before !== null && before.stock === formData.stock
    && before.subCategory === formData.subCategory && before.unitsPerPackage === formData.unitsPerPackage

  return {
    name,
    category: formData.categoryId,
    kind,
    // Un plat composé n'a pas de stock propre : ses éléments sont décomptés à chaque vente.
    components: isDish ? formData.components.filter(c => c.component) : [],
    option_groups: isDish ? formData.optionGroups.map(g => ({
      name: g.name.trim(), min_choices: g.min_choices, max_choices: g.max_choices,
      options: g.options.filter(o => o.component).map(o => ({ component: o.component, extra_price: o.extra_price || '0' })),
    })) : [],
    price: formData.pricePerUnit?.toString() || '0',
    crate_price: formData.cratePrice !== '' && formData.cratePrice !== null && formData.cratePrice !== undefined ? formData.cratePrice.toString() : null,
    unit: unitVal,
    is_active: true,
    brand: '',
    alcohol_percentage: null,
    volume_cl: null,
    attributes: formData.characteristics,
    ...(stockUntouched ? {} : {
      initial_stock: isService || isDish ? -1 : (formData.subCategory === 'casier' ? formData.stock * formData.unitsPerPackage : formData.stock),
    }),
    initial_min_stock: isService || isDish ? 0 : formData.minStock,
    units_per_package: formData.subCategory === 'casier' ? formData.unitsPerPackage : 1,
    supplier: formData.supplierId,
  }
}

interface FormState {
  name: string
  category: string
  categoryId: number | undefined
  subCategory: string
  pricePerUnit: number
  cratePrice: string | number
  unitsPerPackage: number
  stock: number
  unit: string
  supplierId: number | null
  minStock: number
  characteristics: Record<string, string>
  kind: ProductKind
  components: DishComponentRow[]
  optionGroups: DishOptionGroup[]
}

function initialFormState(product: ProductFormValue | null, categories: ProductFormCategory[]): FormState {
  if (product) {
    return {
      name: product.name,
      category: product.category,
      categoryId: product.categoryId,
      subCategory: product.subCategory || 'casier',
      pricePerUnit: product.pricePerUnit,
      cratePrice: product.cratePrice !== null && product.cratePrice !== undefined ? product.cratePrice : '',
      unitsPerPackage: product.unitsPerPackage || 1,
      stock: product.subCategory === 'casier' ? Math.floor(product.stock / (product.unitsPerPackage || 1)) : product.stock,
      unit: product.unit || 'unite',
      supplierId: product.supplierId ?? null,
      minStock: product.minStock || 10,
      characteristics: product.characteristics || {},
      kind: product.kind || 'simple',
      components: product.components || [],
      optionGroups: product.optionGroups || [],
    }
  }
  return {
    name: '',
    category: (categories.find(c => !c.parent) ?? categories[0])?.name ?? 'boisson',
    categoryId: (categories.find(c => !c.parent) ?? categories[0])?.id,
    subCategory: 'casier',
    pricePerUnit: 0,
    cratePrice: '',
    unitsPerPackage: 1,
    stock: 0,
    unit: 'unité',
    supplierId: null,
    minStock: 10,
    characteristics: {},
    kind: 'simple',
    components: [],
    optionGroups: [],
  }
}

interface ProductFormModalProps {
  product: ProductFormValue | null
  categories: ProductFormCategory[]
  suppliers: Supplier[]
  /** Produits existants, proposés comme éléments d'un plat composé. */
  catalog?: DishCandidate[]
  isSaving: boolean
  onSubmit: (apiData: ReturnType<typeof buildProductApiPayload>, photoFile: File | null) => void
  onClose: () => void
  /** Corrige le type d'une catégorie principale (bouton du message « réglée comme boissons »). */
  onFixCategoryType?: (categoryId: number, type: ProductFormCategory['type']) => Promise<void>
}

/**
 * Formulaire d'ajout/édition produit, partagé entre (dashboard)/products et
 * super-admin/produits. Gère son propre état de formulaire ; le composant
 * parent ne fournit que les données de référence (catégories, fournisseurs)
 * et reçoit le payload prêt à envoyer via `onSubmit`, ainsi que le fichier
 * photo choisi (facultatif — `null` si non modifié) : l'upload est un appel
 * multipart séparé géré par le parent (voir uploadProductPhoto), le payload
 * JSON principal ne transite jamais le fichier lui-même.
 */
export default function ProductFormModal({
  product, categories, suppliers, catalog = [], isSaving, onSubmit, onClose, onFixCategoryType,
}: ProductFormModalProps) {
  const [formData, setFormData] = useState<FormState>(() => initialFormState(product, categories))
  const [charKey, setCharKey] = useState('')
  const [charValue, setCharValue] = useState('')
  const [isTemplateDropdownOpen, setIsTemplateDropdownOpen] = useState(false)
  const [templateSearchTerm, setTemplateSearchTerm] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)

  useEffect(() => {
    setFormData(initialFormState(product, categories))
    setCharKey('')
    setCharValue('')
    setIsTemplateDropdownOpen(false)
    setTemplateSearchTerm('')
    setPhotoFile(null)
    setPhotoPreview(product?.photo ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product])

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const currentCategory = categories.find(c => Number(c.id) === Number(formData.categoryId))
  // Le produit est rangé dans la sous-catégorie si elle est choisie, sinon dans la catégorie principale.
  const mainCategoryId = currentCategory?.parent ?? currentCategory?.id
  const mainCategories = categories.filter(c => !c.parent)
  const subCategories = categories.filter(c => c.parent != null && c.parent === mainCategoryId)
  const mainCategory = categories.find(c => c.id === mainCategoryId)
  const currentCategoryCharacteristics = [
    ...(currentCategory?.characteristics || []),
    ...(currentCategory?.parent ? mainCategory?.characteristics || [] : []),
  ]
  const selectCategory = (id: number) => {
    const chosen = categories.find(c => c.id === id)
    setFormData(prev => ({
      ...prev,
      categoryId: id,
      category: chosen?.name || 'boisson',
      // Nouvel article Nourriture : la sous-catégorie suggère la sorte (Accompagnement -> élément...).
      kind: !product && chosen?.type === 'nourriture' ? suggestFoodKind(chosen.parent ? chosen.name : '') : prev.kind,
    }))
  }
  // Le type vient de la catégorie (une sous-catégorie hérite de celui de sa catégorie principale),
  // jamais de son nom : « Nourriture » enregistrée en type Boisson resterait une boisson.
  const categoryType = currentCategory?.type
  const isBoisson = categoryType === 'boisson'
  const isService = categoryType === 'service'
  const isFood = categoryType === 'nourriture'
  const kind: ProductKind = isFood ? formData.kind : 'simple'
  const isDish = kind === 'compose'
  const looksLikeFood = !isFood && /nourrit|nouri|cuisine|plat|repas|accompagn|grillad/i.test(
    `${mainCategory?.name ?? ''} ${currentCategory?.name ?? ''}`,
  )
  const [fixingType, setFixingType] = useState(false)
  // Corrige en un clic le type de la catégorie principale (ses sous-catégories suivent, côté serveur).
  const fixCategoryType = async () => {
    if (!onFixCategoryType || !mainCategory) return
    setFixingType(true)
    try {
      await onFixCategoryType(mainCategory.id, 'nourriture')
      if (!product) {
        setFormData(prev => ({ ...prev, kind: suggestFoodKind(currentCategory?.parent ? currentCategory.name : '') }))
      }
    } catch {
      // Le parent affiche déjà l'erreur.
    } finally {
      setFixingType(false)
    }
  }

  useEffect(() => {
    if (isBoisson) {
      if (!['casier', 'unite'].includes(formData.subCategory)) {
        setFormData(prev => ({ ...prev, subCategory: 'casier' }))
      }
    } else if (formData.subCategory !== 'unite') {
      setFormData(prev => ({ ...prev, subCategory: 'unite' }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.categoryId, formData.category, categoryType])

  const addCharacteristic = () => {
    if (charKey.trim() && charValue.trim()) {
      setFormData(prev => ({ ...prev, characteristics: { ...prev.characteristics, [charKey.trim()]: charValue.trim() } }))
      setCharKey('')
      setCharValue('')
    }
  }

  const removeCharacteristic = (key: string) => {
    setFormData(prev => {
      const next = { ...prev.characteristics }
      delete next[key]
      return { ...prev, characteristics: next }
    })
  }

  const [formError, setFormError] = useState<string | null>(null)
  const [priceMissing, setPriceMissing] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // Un article a 0 F s'encaisserait gratuitement a la caisse. Seul un element de
    // cuisine (accompagnement servi dans un plat) peut ne pas avoir de prix propre.
    if (kind !== 'element' && !(Number(formData.pricePerUnit) > 0)) {
      setPriceMissing(true)
      setFormError(isDish ? 'Indiquez le prix du plat.' : 'Indiquez le prix unitaire (supérieur à 0 F).')
      return
    }
    setPriceMissing(false)
    if (isDish) {
      const components = formData.components.filter(c => c.component)
      if (components.length === 0 && formData.optionGroups.length === 0) {
        setFormError('Ajoutez au moins un élément ou un choix au plat.')
        return
      }
      for (const g of formData.optionGroups) {
        if (!g.name.trim()) { setFormError('Donnez un nom à chaque choix (ex. Accompagnement).'); return }
        if (g.options.filter(o => o.component).length === 0) { setFormError(`Le choix « ${g.name} » ne propose aucune option.`); return }
        if (g.min_choices > g.max_choices) { setFormError(`Le choix « ${g.name} » : le minimum dépasse le maximum.`); return }
      }
    }
    setFormError(null)
    onSubmit(buildProductApiPayload(formData, categories, product), photoFile)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ background: '#1e293b', border: '1px solid #334155' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-white mb-4">
          {product ? 'Modifier le produit' : 'Ajouter un produit'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>
              Nom du produit {currentCategory?.parent ? <span className="text-indigo-400">(facultatif)</span> : '*'}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder={currentCategory?.parent ? `Par défaut : ${currentCategory.name}` : undefined}
              className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition"
              style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              required={!currentCategory?.parent}
            />
          </div>

          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>
              Photo du produit <span className="text-[10px] text-slate-400 font-normal">(Opt.)</span>
            </label>
            <div
              className="flex items-center gap-3 rounded-lg p-3 cursor-pointer transition hover:border-indigo-500"
              style={{ background: 'rgba(51, 65, 85, 0.3)', border: '1px dashed #334155' }}
              onClick={() => document.getElementById('productPhotoInput')?.click()}
            >
              {photoPreview ? (
                <img src={photoPreview} alt="Aperçu" className="w-14 h-14 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(99, 102, 241, 0.1)' }}>
                  <ImagePlus className="w-6 h-6" style={{ color: '#818cf8' }} />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm text-white truncate">{photoFile ? photoFile.name : photoPreview ? 'Changer la photo' : 'Ajouter une photo'}</p>
                <p className="text-xs" style={{ color: '#64748b' }}>JPG, PNG ou WEBP (max 5 Mo)</p>
              </div>
              <input
                id="productPhotoInput" type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden"
                onChange={handlePhotoChange}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Catégorie *</label>
            <select
              value={mainCategoryId || ''}
              onChange={(e) => selectCategory(parseInt(e.target.value))}
              className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition"
              style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
            >
              <option value="" disabled>Sélectionner une catégorie</option>
              {mainCategories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {subCategories.length > 0 && mainCategoryId && (
            <div>
              <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Sous-catégorie (facultatif)</label>
              <select
                value={currentCategory?.parent ? currentCategory.id : ''}
                onChange={(e) => selectCategory(e.target.value ? parseInt(e.target.value) : mainCategoryId)}
                className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              >
                <option value="">Aucune</option>
                {subCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {looksLikeFood && (
            <div className="text-xs rounded-lg px-3 py-2.5 space-y-2" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
              <p>
                <strong>« {mainCategory?.name} » est réglée comme une catégorie de {isBoisson ? 'boissons' : 'services'}.</strong>{' '}
                C&apos;est pour ça que le formulaire vous propose {isBoisson ? 'des casiers' : 'un service'} au lieu
                des plats et des accompagnements.
              </p>
              {onFixCategoryType ? (
                <button
                  type="button"
                  onClick={fixCategoryType}
                  disabled={fixingType}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 transition disabled:opacity-60"
                >
                  {fixingType ? 'Correction…' : `Corriger : « ${mainCategory?.name} » devient une catégorie Nourriture`}
                </button>
              ) : (
                <p>Corrigez son type dans Catégories (icône crayon), en choisissant « Nourriture ».</p>
              )}
            </div>
          )}

          {isFood && (
            <div>
              <label className="block text-xs mb-2" style={{ color: '#94a3b8' }}>Comment vendez-vous cet article ? *</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  { value: 'compose', icon: ChefHat, title: 'Plat composé', hint: 'Plusieurs éléments, avec ou sans choix (accompagnement…)' },
                  { value: 'element', icon: Layers, title: 'Élément / accompagnement', hint: 'Alloco, frites, riz, sauce… vendu seul ou dans un plat' },
                  { value: 'simple', icon: Package, title: 'Article simple', hint: 'Brochette, sandwich, part de gâteau' },
                ] as const).map(option => {
                  const active = formData.kind === option.value
                  const Icon = option.icon
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, kind: option.value }))}
                      className="text-left rounded-xl p-3 transition"
                      style={{
                        background: active ? 'rgba(99, 102, 241, 0.15)' : 'rgba(51, 65, 85, 0.3)',
                        border: `1px solid ${active ? '#6366f1' : '#334155'}`,
                      }}
                      aria-pressed={active}
                    >
                      <Icon className="w-5 h-5 mb-1" style={{ color: active ? '#818cf8' : '#64748b' }} />
                      <p className="text-sm font-semibold text-white">{option.title}</p>
                      <p className="text-[11px] leading-snug" style={{ color: '#94a3b8' }}>{option.hint}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {isBoisson && (
          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Type de vente *</label>
            {isBoisson ? (
              <select
                value={formData.subCategory}
                onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              >
                <option value="casier">Par Casier</option>
                <option value="unite">À l'Unité</option>
              </select>
            ) : (
              <input
                type="text"
                value="À l'unité"
                disabled
                className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition opacity-60"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              />
            )}
          </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>
                {isDish ? 'Prix du plat (F) *' : kind === 'element' ? 'Prix vendu seul (F) *' : isFood ? 'Prix (F) *' : 'Prix unitaire (F) *'}
              </label>
              <NumberInput
                min="0"
                step="50"
                value={formData.pricePerUnit}
                onValueChange={(v) => {
                  setFormData({ ...formData, pricePerUnit: v })
                  if (v > 0) setPriceMissing(false)
                }} fallback={0}
                className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: `1px solid ${priceMissing ? '#ef4444' : '#334155'}` }}
                aria-invalid={priceMissing}
                required
              />
              {priceMissing && <p className="mt-1 text-[11px] text-red-400">Prix obligatoire</p>}
            </div>

            {formData.subCategory === 'casier' && (
              <div>
                <label className="block text-xs mb-1" style={{ color: '#818cf8' }}>
                  Prix du casier (F) <span className="text-[10px] text-slate-400 font-normal">(Opt.)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  placeholder="ex: 4000"
                  value={formData.cratePrice}
                  onChange={(e) => setFormData({ ...formData, cratePrice: e.target.value })}
                  className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition border border-indigo-500/40 focus:border-indigo-400"
                  style={{ background: 'rgba(99, 102, 241, 0.1)' }}
                />
              </div>
            )}

            {isDish ? (
              <div className="col-span-1 sm:col-span-4 p-3 rounded-xl flex items-center gap-2.5" style={{ background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.3)' }}>
                <ChefHat className="w-5 h-5 text-green-400 shrink-0" />
                <p className="text-xs text-slate-300">
                  Pas de stock à saisir : chaque plat vendu retire du stock ses éléments et l&apos;accompagnement choisi.
                </p>
              </div>
            ) : isService ? (
              <div className="col-span-1 sm:col-span-4 p-3 rounded-xl flex items-center gap-2.5" style={{ background: 'rgba(99, 102, 241, 0.12)', border: '1px solid rgba(99, 102, 241, 0.3)' }}>
                <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">Produit de type Service (Chicha, VIP, Pass...)</p>
                  <p className="text-xs text-slate-300">Le stock est automatiquement géré comme <strong>Illimité</strong>.</p>
                </div>
              </div>
            ) : (
              <>
                {formData.subCategory === 'casier' ? (
                  <>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Nb unités/casier *</label>
                      <NumberInput
                        min="1"
                        step="1"
                        value={formData.unitsPerPackage}
                        onValueChange={(v) => setFormData({ ...formData, unitsPerPackage: v })} fallback={1} integer
                        className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition"
                        style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Nombre de casiers</label>
                      <NumberInput
                        min="0"
                        step="1"
                        value={formData.stock}
                        onValueChange={(v) => setFormData({ ...formData, stock: v })} fallback={0} integer
                        className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition"
                        style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>{kind === 'element' ? 'Portions en stock' : 'Quantité en stock'}</label>
                    <NumberInput
                      min="0"
                      step="1"
                      value={formData.stock < 0 ? 0 : formData.stock}
                      onValueChange={(v) => setFormData({ ...formData, stock: v })} fallback={0} integer
                      className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition"
                      style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Seuil alerte</label>
                  <NumberInput
                    min="0"
                    step="1"
                    value={formData.minStock}
                    onValueChange={(v) => setFormData({ ...formData, minStock: v })} fallback={0} integer
                    className="w-full rounded-lg px-3 py-2.5 text-white text-sm outline-none transition"
                    style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
                  />
                </div>
              </>
            )}
          </div>

          {isDish && (
            <DishCompositionEditor
              dishId={product?.id}
              candidates={catalog}
              categories={categories}
              components={formData.components}
              optionGroups={formData.optionGroups}
              onChange={(components, optionGroups) => setFormData(prev => ({ ...prev, components, optionGroups }))}
            />
          )}

          {isBoisson && formData.subCategory === 'casier' && (
            <p className="text-xs" style={{ color: '#22c55e' }}>
              Total en stock : {formData.unitsPerPackage * formData.stock} unités
            </p>
          )}

          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Fournisseur</label>
            <select
              value={formData.supplierId || ''}
              onChange={(e) => setFormData({ ...formData, supplierId: e.target.value ? parseInt(e.target.value) : null })}
              className="w-full rounded-lg px-4 py-2.5 text-white text-sm outline-none transition"
              style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
            >
              <option value="">Aucun</option>
              {suppliers.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs mb-1" style={{ color: '#94a3b8' }}>Caractéristiques</label>

            {formData.categoryId && currentCategoryCharacteristics.length > 0 && (
              <div className="mb-3 relative">
                <button
                  type="button"
                  onClick={() => { setIsTemplateDropdownOpen(!isTemplateDropdownOpen); setTemplateSearchTerm('') }}
                  className="w-full flex items-center justify-between rounded-lg px-4 py-2.5 text-left text-sm outline-none transition"
                  style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px dashed #6366f1', color: '#818cf8' }}
                >
                  <span>+ Charger depuis un modèle existant...</span>
                  <Search className="w-4 h-4 opacity-60" />
                </button>

                {isTemplateDropdownOpen && (
                  <div className="absolute left-0 right-0 mt-1 rounded-lg border z-50 overflow-hidden shadow-2xl" style={{ background: '#1e293b', borderColor: '#334155' }}>
                    <div className="p-2 border-b" style={{ borderColor: '#334155' }}>
                      <input
                        type="text"
                        placeholder="Rechercher un modèle..."
                        value={templateSearchTerm}
                        onChange={(e) => setTemplateSearchTerm(e.target.value)}
                        className="w-full rounded-md px-3 py-1.5 bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        autoFocus
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto py-1">
                      {currentCategoryCharacteristics
                        .filter((char) => char.name.toLowerCase().includes(templateSearchTerm.toLowerCase()))
                        .map((char) => (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => {
                              if (char.attributes) {
                                setFormData(prev => ({ ...prev, characteristics: { ...prev.characteristics, ...char.attributes } }))
                              }
                              setIsTemplateDropdownOpen(false)
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-white hover:bg-indigo-600 transition"
                          >
                            {char.name}
                          </button>
                        ))}
                      {currentCategoryCharacteristics.filter((char) => char.name.toLowerCase().includes(templateSearchTerm.toLowerCase())).length === 0 && (
                        <p className="px-4 py-2 text-xs text-slate-500 italic">Aucun modèle trouvé</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={charKey}
                onChange={(e) => setCharKey(e.target.value)}
                placeholder="Clé (ex: Taux d'alcool)"
                className="flex-1 rounded-lg px-4 py-2 text-white text-sm outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              />
              <input
                type="text"
                value={charValue}
                onChange={(e) => setCharValue(e.target.value)}
                placeholder="Valeur (ex: 40%)"
                className="flex-1 rounded-lg px-4 py-2 text-white text-sm outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
              />
              <button
                type="button"
                onClick={addCharacteristic}
                disabled={!charKey.trim() || !charValue.trim()}
                className="px-3 py-2 rounded-lg text-xs font-medium transition disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {Object.entries(formData.characteristics || {}).map(([key, value]) => (
                <span key={key} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs" style={{ background: 'rgba(51, 65, 85, 0.5)', color: '#94a3b8' }}>
                  {key}: {value}
                  <button type="button" onClick={() => removeCharacteristic(key)} className="hover:text-red-400">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            {(!formData.characteristics || Object.keys(formData.characteristics).length === 0) && (
              <p className="text-xs mt-1" style={{ color: '#64748b' }}>Aucune caractéristique ajoutée</p>
            )}
          </div>

          {formError && (
            <p className="text-sm rounded-lg px-3 py-2" style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#f87171' }} role="alert">
              {formError}
            </p>
          )}

          <div className="flex gap-3 pt-4 border-t" style={{ borderColor: '#334155' }}>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 hover:scale-[1.02] hover:bg-slate-700/50 active:scale-[0.98]"
              style={{ background: 'transparent', border: '1px solid #334155', color: '#94a3b8' }}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 py-2.5 rounded-lg text-white text-sm font-semibold transition-all duration-200 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50"
              style={{ background: '#4f46e5', boxShadow: '0 10px 25px -5px rgba(99, 102, 241, 0.3)' }}
            >
              {isSaving ? (
                <>
                  <img src="/logos/NOXIA_Orbit_Logo.svg" alt="NOXIA" className="w-4 h-4 animate-spin" />
                  Enregistrement...
                </>
              ) : (
                product ? 'Modifier' : 'Ajouter'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
