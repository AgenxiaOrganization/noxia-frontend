'use client'

import { useEffect, useState } from 'react'
import { Ban, History, Minus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Sale, SaleModification, saleItemLabel } from '../../lib/api/sales'
import DishOptionChooser from './DishOptionChooser'
import FormulaChooser from './FormulaChooser'
import { Product, chosenOptions } from './types'

interface Line {
  key: string
  /** Ligne déjà facturée ; absent pour un article ajouté. */
  id?: number
  label: string
  /** Prix d'une unité, ou d'un pack pour une formule. */
  price: number
  qty: string
  isFormula: boolean
  added?: { product: number; formula?: number; options?: number[] }
}

const PAYMENT_METHODS: { value: Sale['payment_method']; label: string }[] = [
  { value: 'cash', label: 'Espèces' },
  { value: 'mobile_money', label: 'Mobile Money' },
  { value: 'card', label: 'Carte bancaire' },
  { value: 'other', label: 'Autre' },
]
const REASONS = {
  modify: ['Erreur de quantité', 'Mauvais article', 'Mauvais moyen de paiement'],
  cancel: ['Vente saisie deux fois', 'Client parti sans consommer', 'Article retourné'],
}

const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} F`
const quantity = (value: string) => parseFloat(value.replace(',', '.')) || 0

function linesOf(sale: Sale): Line[] {
  return sale.items.map(item => {
    const isFormula = Boolean(item.formula_name)
    const qty = isFormula ? item.formula_count || 1 : parseFloat(item.quantity)
    return {
      key: `vente-${item.id}`,
      id: item.id,
      label: isFormula ? `${item.formula_name} (${item.product_name})` : saleItemLabel(item),
      price: isFormula ? parseFloat(item.subtotal || '0') / qty : parseFloat(item.unit_price),
      qty: String(qty),
      isFormula,
    }
  })
}

interface SaleCorrectionModalProps {
  sale: Sale | null
  products: Product[]
  modifySale: (id: number, data: SaleModification) => Promise<Sale>
  cancelSale: (id: number, data: { reason: string; restock: boolean }) => Promise<Sale>
  onDone: () => void
  onClose: () => void
}

/** Modifier ou annuler une vente déjà encaissée. Le serveur recalcule tout (total, stock) et garde l'historique. */
export default function SaleCorrectionModal({ sale, products, modifySale, cancelSale, onDone, onClose }: SaleCorrectionModalProps) {
  const [mode, setMode] = useState<'modify' | 'cancel'>('modify')
  const [lines, setLines] = useState<Line[]>([])
  const [method, setMethod] = useState<Sale['payment_method']>('cash')
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dish, setDish] = useState<Product | null>(null)
  const [withFormulas, setWithFormulas] = useState<Product | null>(null)

  useEffect(() => {
    if (!sale) return
    setMode('modify')
    setLines(linesOf(sale))
    setMethod(sale.payment_method)
    setReason('')
    setRestock(true)
  }, [sale])

  if (!sale) return null

  const oldTotal = parseFloat(sale.total_amount) || 0
  const total = lines.reduce((acc, line) => acc + line.price * quantity(line.qty), 0)
  const difference = Math.round(total - oldTotal)
  const invalid = lines.length === 0
    || lines.some(l => quantity(l.qty) <= 0 || (l.isFormula && !Number.isInteger(quantity(l.qty))))
  const original = linesOf(sale)
  const unchanged = method === sale.payment_method && lines.length === original.length
    && lines.every((l, i) => l.id === original[i].id && quantity(l.qty) === quantity(original[i].qty))
  const missing = !reason.trim() ? 'Indiquez le motif'
    : mode === 'cancel' ? null
    : invalid ? (lines.length === 0 ? 'Gardez au moins un article' : 'Quantité incorrecte')
    : unchanged ? 'Aucun changement' : null

  const setQty = (key: string, qty: string) => setLines(prev => prev.map(l => l.key === key ? { ...l, qty } : l))

  const addLine = (product: Product, formulaId: number | null, optionIds: number[] = []) => {
    const formula = product.formulas?.find(f => f.id === formulaId)
    const options = chosenOptions(product, optionIds)
    setLines(prev => [...prev, {
      key: `ajout-${Date.now()}-${prev.length}`,
      label: formula ? `${formula.name} (${product.name})`
        : options.length ? `${product.name} (${options.map(o => o.name).join(', ')})` : product.name,
      price: formula ? formula.price : product.price + options.reduce((acc, o) => acc + o.extraPrice, 0),
      qty: '1',
      isFormula: Boolean(formula),
      added: { product: product.id, ...(formula ? { formula: formula.id } : {}), ...(optionIds.length ? { options: optionIds } : {}) },
    }])
  }

  const chooseProduct = (id: number) => {
    const product = products.find(p => p.id === id)
    if (!product) return
    if (product.kind === 'compose' && product.optionGroups?.length) setDish(product)
    else if (product.formulas?.length) setWithFormulas(product)
    else addLine(product, null)
  }

  const submit = async () => {
    setSaving(true)
    try {
      if (mode === 'cancel') {
        await cancelSale(sale.id, { reason: reason.trim(), restock })
        toast.success(`Vente #${sale.id} annulée`)
      } else {
        await modifySale(sale.id, {
          reason: reason.trim(),
          payment_method: method,
          items: lines.map(l => ({ ...(l.id ? { id: l.id } : l.added!), quantity: String(quantity(l.qty)) })),
        })
        toast.success(`Vente #${sale.id} modifiée`)
      }
      onDone()
      onClose()
    } catch (err) {
      // Le serveur précise la cause (stock insuffisant, droit manquant…).
      toast.error(err instanceof Error && err.message ? err.message : 'La correction a échoué. Réessayez.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Corriger la vente ${sale.id}`}>
      <div className="bg-dark-900 border border-dark-700/80 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92vh]">
        <div className="p-4 border-b border-dark-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Corriger la vente #{sale.id}</h3>
          <button onClick={onClose} aria-label="Fermer" className="p-1 rounded-lg text-dark-400 hover:text-white hover:bg-dark-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setMode('modify')} aria-pressed={mode === 'modify'}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl border font-medium cursor-pointer ${mode === 'modify' ? 'border-indigo-500 bg-indigo-500/15 text-white' : 'border-dark-700 text-dark-400 hover:text-white'}`}>
              <Pencil className="w-4 h-4" /> Modifier
            </button>
            <button type="button" onClick={() => setMode('cancel')} aria-pressed={mode === 'cancel'}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl border font-medium cursor-pointer ${mode === 'cancel' ? 'border-red-500 bg-red-500/15 text-white' : 'border-dark-700 text-dark-400 hover:text-white'}`}>
              <Ban className="w-4 h-4" /> Annuler la vente
            </button>
          </div>

          {mode === 'modify' ? (
            <>
              <ul className="rounded-xl border border-dark-800 divide-y divide-dark-800/60">
                {lines.map(line => (
                  <li key={line.key} className="p-3 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-white truncate">{line.label}</p>
                      <p className="text-xs text-dark-400">
                        {money(line.price)}{line.isFormula ? ' le pack' : ''}{line.id ? '' : ' • ajouté'}
                      </p>
                    </div>
                    <button type="button" aria-label={`Diminuer ${line.label}`} onClick={() => setQty(line.key, String(Math.max(1, quantity(line.qty) - 1)))}
                      className="p-2 rounded-lg bg-dark-800 text-white hover:bg-dark-700 cursor-pointer"><Minus className="w-4 h-4" /></button>
                    <input value={line.qty} inputMode="decimal" aria-label={`Quantité de ${line.label}`} onChange={e => setQty(line.key, e.target.value)}
                      className="w-14 text-center py-1.5 rounded-lg bg-dark-950 border border-dark-700 text-white outline-none focus:border-indigo-500" />
                    <button type="button" aria-label={`Augmenter ${line.label}`} onClick={() => setQty(line.key, String(quantity(line.qty) + 1))}
                      className="p-2 rounded-lg bg-dark-800 text-white hover:bg-dark-700 cursor-pointer"><Plus className="w-4 h-4" /></button>
                    <button type="button" aria-label={`Retirer ${line.label}`} onClick={() => setLines(prev => prev.filter(l => l.key !== line.key))}
                      className="p-2 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </li>
                ))}
                {lines.length === 0 && (
                  <li className="p-3 text-dark-400">Plus aucun article. Pour tout retirer, utilisez « Annuler la vente ».</li>
                )}
              </ul>

              <select value="" aria-label="Ajouter un article" onChange={e => chooseProduct(Number(e.target.value))}
                className="w-full rounded-xl px-3 py-2.5 bg-dark-950 border border-dark-700 text-white outline-none focus:border-indigo-500">
                <option value="">+ Ajouter un article…</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name} — {money(p.price)}</option>)}
              </select>

              <label className="block space-y-1">
                <span className="text-xs text-dark-400">Moyen de paiement</span>
                <select value={method} onChange={e => setMethod(e.target.value as Sale['payment_method'])}
                  className="w-full rounded-xl px-3 py-2.5 bg-dark-950 border border-dark-700 text-white outline-none focus:border-indigo-500">
                  {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </label>

              <div className="rounded-xl bg-dark-950 border border-dark-800 p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs text-dark-400">Nouveau total {difference !== 0 && `(avant : ${money(oldTotal)})`}</p>
                  <p className="text-lg font-bold text-white">{money(total)}</p>
                </div>
                {difference !== 0 && (
                  <p className={`font-semibold ${difference < 0 ? 'text-orange-400' : 'text-emerald-400'}`}>
                    {difference < 0 ? `À rendre : ${money(-difference)}` : `À encaisser : ${money(difference)}`}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 space-y-3">
              <p className="text-white">
                {money(oldTotal)} seront retirés du chiffre d&apos;affaires. Une vente annulée ne peut pas être rétablie.
              </p>
              <label className="flex items-start gap-2 text-white cursor-pointer">
                <input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} className="mt-1" />
                <span>
                  Remettre les articles en stock
                  <span className="block text-xs text-dark-400">Décochez s&apos;ils ont été consommés, cassés ou perdus.</span>
                </span>
              </label>
            </div>
          )}

          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-xs text-dark-400">Motif (obligatoire)</span>
              <input value={reason} maxLength={255} onChange={e => setReason(e.target.value)} placeholder="Pourquoi cette correction ?"
                className="w-full rounded-xl px-3 py-2.5 bg-dark-950 border border-dark-700 text-white outline-none focus:border-indigo-500" />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REASONS[mode].map(text => (
                <button key={text} type="button" onClick={() => setReason(text)}
                  className="px-2.5 py-1.5 rounded-lg bg-dark-800 text-xs text-dark-300 hover:text-white cursor-pointer">{text}</button>
              ))}
            </div>
          </div>

          <SaleHistory sale={sale} />
        </div>

        <div className="p-4 border-t border-dark-800 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-dark-700 bg-dark-800 hover:bg-dark-700 text-sm text-white cursor-pointer">Fermer</button>
          <button onClick={submit} disabled={saving || missing !== null}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${mode === 'cancel' ? 'bg-red-600 hover:bg-red-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
            {saving ? 'Enregistrement…' : missing ?? (mode === 'cancel' ? "Confirmer l'annulation" : 'Enregistrer')}
          </button>
        </div>
      </div>

      <DishOptionChooser product={dish} onChoose={ids => { if (dish) addLine(dish, null, ids); setDish(null) }} onClose={() => setDish(null)} />
      <FormulaChooser product={withFormulas} onChoose={id => { if (withFormulas) addLine(withFormulas, id); setWithFormulas(null) }} onClose={() => setWithFormulas(null)} />
    </div>
  )
}

/** Corrections déjà faites sur une vente : qui, quand, pourquoi. */
export function SaleHistory({ sale }: { sale: Sale }) {
  if (!sale.changes?.length) return null
  return (
    <div className="space-y-2 text-xs">
      <p className="flex items-center gap-1.5 font-semibold text-dark-400"><History className="w-3.5 h-3.5" /> Historique</p>
      {sale.changes.map(change => (
        <div key={change.id} className="p-2.5 rounded-xl bg-dark-950 border border-dark-800 space-y-0.5">
          <p className="text-white">
            {change.kind === 'cancelled' ? 'Annulée' : 'Modifiée'} par {change.changed_by_name} le{' '}
            {new Date(change.created_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
          </p>
          <p className="text-dark-400">Motif : {change.reason}</p>
          {change.kind === 'modified' && change.before.total_amount !== change.after.total_amount && (
            <p className="text-dark-400">{money(parseFloat(change.before.total_amount))} → {money(parseFloat(change.after.total_amount))}</p>
          )}
        </div>
      ))}
    </div>
  )
}
