'use client'

import { ListPlus, Plus, Trash2 } from 'lucide-react'
import { NumberInput } from '@/components/ui/NumberInput'
import type { DishOptionGroup, ProductKind } from '@/lib/api/catalog'
import type { ProductFormCategory } from './ProductFormModal'

/** Produit du catalogue proposable comme élément d'un plat. */
export interface DishCandidate {
  id: number
  name: string
  kind?: ProductKind
  categoryId?: number
}

export interface DishComponentRow {
  component: number
  quantity: string
}

interface DishCompositionEditorProps {
  dishId?: number
  candidates: DishCandidate[]
  categories: ProductFormCategory[]
  components: DishComponentRow[]
  optionGroups: DishOptionGroup[]
  onChange: (components: DishComponentRow[], optionGroups: DishOptionGroup[]) => void
}

const fieldStyle = { background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }
const inputClass = 'rounded-lg px-3 py-2 text-white text-sm outline-none'

/**
 * Composition d'un plat : éléments toujours présents, puis choix proposés au client
 * (ex. « Accompagnement » : alloco, frites, attiéké +500 F). Un élément est un produit
 * existant (jamais un autre plat) : sa vente dans le plat retire sa portion du stock.
 */
export default function DishCompositionEditor({
  dishId, candidates, categories, components, optionGroups, onChange,
}: DishCompositionEditorProps) {
  const usable = candidates
    .filter(c => c.kind !== 'compose' && c.id !== dishId)
    // Les éléments (accompagnements, portions) d'abord, puis le reste du catalogue.
    .sort((a, b) => Number(b.kind === 'element') - Number(a.kind === 'element') || a.name.localeCompare(b.name))
  const nameOf = (id: number) => usable.find(c => c.id === id)?.name ?? ''

  // Sous-catégories Nourriture qui contiennent des éléments : un clic crée le choix complet.
  const foodSubcategories = categories.filter(c => c.parent && c.type === 'nourriture')
    .map(sub => ({ sub, items: usable.filter(c => c.categoryId === sub.id) }))
    .filter(entry => entry.items.length > 0)

  const setComponents = (next: DishComponentRow[]) => onChange(next, optionGroups)
  const setGroups = (next: DishOptionGroup[]) => onChange(components, next)
  const updateGroup = (index: number, patch: Partial<DishOptionGroup>) =>
    setGroups(optionGroups.map((g, i) => (i === index ? { ...g, ...patch } : g)))

  const addGroupFrom = (name: string, items: DishCandidate[]) => {
    let unique = name
    for (let n = 2; optionGroups.some(g => g.name.trim().toLowerCase() === unique.toLowerCase()); n++) unique = `${name} ${n}`
    setGroups([...optionGroups, {
      name: unique, min_choices: 1, max_choices: 1,
      options: items.map(item => ({ component: item.id, extra_price: '0' })),
    }])
  }

  const elementSelect = (value: number, onSelect: (id: number) => void, taken: number[]) => (
    <select
      value={value || ''}
      onChange={e => onSelect(Number(e.target.value))}
      className={`${inputClass} flex-1 min-w-0`}
      style={fieldStyle}
    >
      <option value="" disabled>Choisir un élément…</option>
      {usable.map(c => (
        <option key={c.id} value={c.id} disabled={c.id !== value && taken.includes(c.id)}>
          {c.name}{c.kind === 'element' ? '' : ' (article)'}
        </option>
      ))}
    </select>
  )

  if (usable.length === 0) {
    return (
      <div className="rounded-xl p-3 text-xs" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
        Aucun élément à mettre dans ce plat pour l&apos;instant. Créez d&apos;abord vos éléments
        (poulet, alloco, frites, sauce…) avec la sorte « Élément / accompagnement », puis revenez composer le plat.
      </div>
    )
  }

  return (
    <div className="space-y-4 rounded-xl p-4" style={{ background: 'rgba(15, 23, 42, 0.4)', border: '1px solid #334155' }}>
      <section className="space-y-2">
        <div>
          <p className="text-sm font-semibold text-white">Toujours dans le plat</p>
          <p className="text-xs" style={{ color: '#94a3b8' }}>Ex. 1 portion de poulet, 1 sauce piment. Quantité retirée du stock par plat vendu.</p>
        </div>
        {components.map((row, index) => (
          <div key={index} className="flex gap-2 items-center">
            {elementSelect(row.component, id => setComponents(components.map((c, i) => (i === index ? { ...c, component: id } : c))),
              components.map(c => c.component))}
            <input
              type="number" min="0.01" step="0.5" value={row.quantity}
              onChange={e => setComponents(components.map((c, i) => (i === index ? { ...c, quantity: e.target.value } : c)))}
              className={`${inputClass} w-20`} style={fieldStyle} aria-label="Quantité par plat"
            />
            <button type="button" onClick={() => setComponents(components.filter((_, i) => i !== index))}
              className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-700" title="Retirer">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setComponents([...components, { component: 0, quantity: '1' }])}
          className="text-xs font-medium flex items-center gap-1" style={{ color: '#818cf8' }}>
          <Plus className="w-3.5 h-3.5" /> Ajouter un élément
        </button>
      </section>

      <section className="space-y-3 pt-3 border-t" style={{ borderColor: '#334155' }}>
        <div>
          <p className="text-sm font-semibold text-white">Choix du client</p>
          <p className="text-xs" style={{ color: '#94a3b8' }}>Ex. « Accompagnement » : alloco, frites ou attiéké (+500 F). Le caissier choisit à la vente.</p>
        </div>

        {optionGroups.map((group, gi) => (
          <div key={gi} className="rounded-lg p-3 space-y-2" style={{ background: 'rgba(51, 65, 85, 0.25)', border: '1px solid #334155' }}>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                value={group.name} placeholder="Nom du choix (ex. Accompagnement)"
                onChange={e => updateGroup(gi, { name: e.target.value })}
                className={`${inputClass} flex-1 min-w-[10rem]`} style={fieldStyle}
              />
              <label className="flex items-center gap-1 text-xs" style={{ color: '#94a3b8' }}>
                <input type="checkbox" checked={group.min_choices > 0}
                  onChange={e => updateGroup(gi, { min_choices: e.target.checked ? 1 : 0 })} />
                Obligatoire
              </label>
              <label className="flex items-center gap-1 text-xs" style={{ color: '#94a3b8' }}>
                Jusqu&apos;à
                <NumberInput integer fallback={1} min="1" max={Math.max(group.options.length, 1)} value={group.max_choices}
                  onValueChange={v => updateGroup(gi, { max_choices: Math.max(1, v) })}
                  className={`${inputClass} w-14 py-1`} style={fieldStyle} />
                choix
              </label>
              <button type="button" onClick={() => setGroups(optionGroups.filter((_, i) => i !== gi))}
                className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-700" title="Supprimer ce choix">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {group.options.map((option, oi) => (
              <div key={oi} className="flex gap-2 items-center pl-2">
                {elementSelect(option.component,
                  id => updateGroup(gi, { options: group.options.map((o, i) => (i === oi ? { ...o, component: id } : o)) }),
                  group.options.map(o => o.component))}
                <div className="flex items-center gap-1">
                  <span className="text-xs" style={{ color: '#94a3b8' }}>+</span>
                  <input
                    type="number" min="0" step="50" value={option.extra_price}
                    onChange={e => updateGroup(gi, { options: group.options.map((o, i) => (i === oi ? { ...o, extra_price: e.target.value } : o)) })}
                    className={`${inputClass} w-24`} style={fieldStyle} aria-label={`Supplément pour ${nameOf(option.component) || 'cette option'}`}
                  />
                  <span className="text-xs" style={{ color: '#94a3b8' }}>F</span>
                </div>
                <button type="button" onClick={() => updateGroup(gi, { options: group.options.filter((_, i) => i !== oi) })}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-700" title="Retirer l'option">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button type="button"
              onClick={() => updateGroup(gi, { options: [...group.options, { component: 0, extra_price: '0' }] })}
              className="text-xs font-medium flex items-center gap-1 pl-2" style={{ color: '#818cf8' }}>
              <Plus className="w-3.5 h-3.5" /> Ajouter une option
            </button>
          </div>
        ))}

        <div className="flex flex-wrap gap-2">
          {foodSubcategories.map(({ sub, items }) => (
            <button key={sub.id} type="button" onClick={() => addGroupFrom(sub.name, items)}
              className="text-xs font-medium flex items-center gap-1 px-3 py-1.5 rounded-lg"
              style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#a5b4fc' }}>
              <ListPlus className="w-3.5 h-3.5" /> Proposer « {sub.name} » ({items.length})
            </button>
          ))}
          <button type="button" onClick={() => addGroupFrom('Accompagnement', [])}
            className="text-xs font-medium flex items-center gap-1 px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(51, 65, 85, 0.5)', color: '#cbd5e1' }}>
            <Plus className="w-3.5 h-3.5" /> Nouveau choix
          </button>
        </div>
      </section>
    </div>
  )
}
