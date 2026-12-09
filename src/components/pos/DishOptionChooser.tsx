'use client'

import { useEffect, useState } from 'react'
import { Check, ChefHat, X } from 'lucide-react'
import { Product } from './types'

interface DishOptionChooserProps {
  product: Product | null
  onChoose: (optionIds: number[]) => void
  onClose: () => void
}

/** Choix de l'accompagnement (et des autres options) d'un plat composé, avant l'ajout au panier. */
export default function DishOptionChooser({ product, onChoose, onClose }: DishOptionChooserProps) {
  const [selected, setSelected] = useState<number[]>([])

  useEffect(() => { setSelected([]) }, [product])

  if (!product) return null
  const groups = product.optionGroups ?? []

  const toggle = (groupId: number, optionId: number) => {
    const group = groups.find(g => g.id === groupId)
    if (!group) return
    const groupIds = group.options.map(o => o.id)
    setSelected(prev => {
      if (prev.includes(optionId)) return prev.filter(id => id !== optionId)
      const inGroup = prev.filter(id => groupIds.includes(id))
      // Un seul choix possible : on remplace ; sinon on ajoute tant que le maximum n'est pas atteint.
      if (group.maxChoices === 1) return [...prev.filter(id => !groupIds.includes(id)), optionId]
      return inGroup.length >= group.maxChoices ? prev : [...prev, optionId]
    })
  }

  const missing = groups.filter(g => selected.filter(id => g.options.some(o => o.id === id)).length < g.minChoices)
  const extra = groups.flatMap(g => g.options).filter(o => selected.includes(o.id)).reduce((acc, o) => acc + o.extraPrice, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl p-4 glass-card border border-dark-800/60 bg-dark-900 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-white truncate flex items-center gap-2"><ChefHat className="w-4 h-4 text-primary-400" /> {product.name}</h3>
          <button onClick={onClose} className="p-1.5 rounded-full text-dark-400 hover:text-white hover:bg-white/5" aria-label="Fermer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {groups.map(group => (
            <fieldset key={group.id} className="space-y-1.5">
              <legend className="text-sm font-semibold text-white mb-1">
                {group.name}
                <span className="ml-2 text-xs font-normal text-dark-400">
                  {group.minChoices > 0 ? 'obligatoire' : 'facultatif'}{group.maxChoices > 1 ? ` • jusqu'à ${group.maxChoices}` : ''}
                </span>
              </legend>
              {group.options.map(option => {
                const active = selected.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggle(group.id, option.id)}
                    aria-pressed={active}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border transition text-left ${
                      active ? 'border-primary-500 bg-primary-500/10' : 'border-dark-800/60 hover:border-primary-500/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm text-white">
                      <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${active ? 'bg-primary-500 border-primary-500' : 'border-dark-600'}`}>
                        {active && <Check className="w-3 h-3 text-white" />}
                      </span>
                      {option.name}
                    </span>
                    <span className="text-xs text-dark-400">{option.extraPrice > 0 ? `+${option.extraPrice.toLocaleString()} F` : 'inclus'}</span>
                  </button>
                )
              })}
            </fieldset>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onChoose(selected)}
          disabled={missing.length > 0}
          className="mt-4 w-full py-2.5 rounded-xl text-sm font-semibold text-white bg-primary-600 hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {missing.length > 0
            ? `Choisir : ${missing.map(g => g.name.toLowerCase()).join(', ')}`
            : `Ajouter • ${(product.price + extra).toLocaleString()} F`}
        </button>
      </div>
    </div>
  )
}
