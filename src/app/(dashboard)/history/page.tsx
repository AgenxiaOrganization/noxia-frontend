'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  History, Search, ChevronDown, ChevronLeft, ChevronRight, Receipt, Ban, Pencil,
  Banknote, Smartphone, CreditCard, Wallet, Monitor, Globe, Download, Loader2, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { getSalesHistory, saleItemLabel, type SaleHistoryFilters, type SaleHistoryPage } from '@/lib/api/sales'
import { downloadCompanyData } from '@/lib/api/dataExport'
import { getMembership } from '@/lib/auth'
import Loader from '@/components/ui/Loader'

type HistorySale = SaleHistoryPage['results'][number]

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Espèces', mobile_money: 'Mobile Money', card: 'Carte', other: 'Autre',
}
const PAYMENT_ICONS: Record<string, typeof Banknote> = {
  cash: Banknote, mobile_money: Smartphone, card: CreditCard, other: Wallet,
}
const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  paid: { label: 'Payée', className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' },
  cancelled: { label: 'Annulée', className: 'bg-red-500/10 text-red-400 border-red-500/30' },
  open: { label: 'Ouverte', className: 'bg-amber-500/10 text-amber-400 border-amber-500/30' },
}

const formatMoney = (value: string | number | undefined) =>
  `${Math.round(Number(value) || 0).toLocaleString('fr-FR')} F`
const formatDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : ''
const formatQty = (value: string) => {
  const n = Number(value)
  return Number.isInteger(n) ? String(n) : n.toLocaleString('fr-FR')
}

const inputClass =
  'rounded-xl px-3 py-2.5 text-sm text-white outline-none bg-dark-800/60 border border-dark-700/60 focus:border-primary-500/50 transition-colors'

export default function SalesHistoryPage() {
  const [filters, setFilters] = useState<SaleHistoryFilters>({ page: 1, page_size: 25 })
  const [search, setSearch] = useState('')
  const [data, setData] = useState<SaleHistoryPage | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  useEffect(() => { setIsAdmin(getMembership()?.role === 'administrateur') }, [])

  // Recherche : envoyée au serveur 400 ms après la dernière frappe.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters(f => (f.q ?? '') === search.trim() ? f : { ...f, q: search.trim(), page: 1 })
    }, 400)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    setIsLoading(true)
    try {
      setData(await getSalesHistory(filters))
    } catch (err) {
      console.error(err)
      toast.error("Impossible de charger l'historique des ventes.")
    } finally {
      setIsLoading(false)
    }
  }, [filters])

  useEffect(() => { load() }, [load])

  const setFilter = (key: keyof SaleHistoryFilters, value: string) =>
    setFilters(f => ({ ...f, [key]: value, page: 1 }))

  const hasFilters = Boolean(filters.date_from || filters.date_to || filters.status || filters.payment_method
    || filters.source || filters.cashier || filters.q)
  const resetFilters = () => {
    setSearch('')
    setFilters({ page: 1, page_size: filters.page_size })
  }

  const handleExport = async () => {
    setIsExporting(true)
    try {
      await downloadCompanyData()
      toast.success('Vos données ont été téléchargées.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Le téléchargement a échoué.')
    } finally {
      setIsExporting(false)
    }
  }

  const page = filters.page ?? 1
  const pageCount = data ? Math.max(1, Math.ceil(data.count / (filters.page_size ?? 25))) : 1

  return (
    <div className="p-3 xs:p-4 sm:p-6 md:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-primary-500/15 border border-primary-500/30 flex items-center justify-center shrink-0">
            <History className="w-5 h-5 sm:w-6 sm:h-6 text-primary-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl md:text-2xl font-display font-bold text-white">Historique des ventes</h1>
            <p className="text-xs sm:text-sm text-dark-400">
              {data && !data.sees_all
                ? 'Les ventes que vous avez encaissées, de la plus récente à la plus ancienne.'
                : "Toutes les ventes de l'établissement, de la plus récente à la plus ancienne."}
            </p>
          </div>
        </div>
        {isAdmin && (
          <button
            onClick={handleExport}
            disabled={isExporting}
            className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-dark-800/60 border border-dark-700/60 hover:border-primary-500/50 transition flex items-center gap-2 disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Tout exporter (Excel)
          </button>
        )}
      </div>

      {/* Filtres */}
      <div className="rounded-2xl border border-dark-800/60 bg-dark-900/50 p-3 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="N° de vente, n° de ticket ou article (ex : Régab)"
            className={`${inputClass} w-full pl-9 placeholder:text-dark-500`}
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-dark-400">
            Du
            <input type="date" value={filters.date_from ?? ''} onChange={e => setFilter('date_from', e.target.value)} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-dark-400">
            Au
            <input type="date" value={filters.date_to ?? ''} onChange={e => setFilter('date_to', e.target.value)} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-dark-400">
            Statut
            <select value={filters.status ?? ''} onChange={e => setFilter('status', e.target.value)} className={inputClass}>
              <option value="">Tous</option>
              <option value="paid">Payées</option>
              <option value="cancelled">Annulées</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-dark-400">
            Paiement
            <select value={filters.payment_method ?? ''} onChange={e => setFilter('payment_method', e.target.value)} className={inputClass}>
              <option value="">Tous</option>
              {Object.entries(PAYMENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-dark-400">
            Origine
            <select value={filters.source ?? ''} onChange={e => setFilter('source', e.target.value)} className={inputClass}>
              <option value="">Toutes</option>
              <option value="web">Site web ou bot</option>
              <option value="desktop">Caisse Windows</option>
            </select>
          </label>
          {data?.sees_all && (
            <label className="flex flex-col gap-1 text-[11px] text-dark-400">
              Encaissée par
              <select value={filters.cashier ?? ''} onChange={e => setFilter('cashier', e.target.value)} className={inputClass}>
                <option value="">Tout le monde</option>
                {(data.cashiers ?? []).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {hasFilters && (
          <button onClick={resetFilters} className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1">
            <X className="w-3.5 h-3.5" /> Effacer les filtres
          </button>
        )}
      </div>

      {/* Totaux de la sélection */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Ventes trouvées', value: data.summary.count.toLocaleString('fr-FR') },
            { label: 'Ventes payées', value: data.summary.paid_count.toLocaleString('fr-FR') },
            { label: 'Montant encaissé', value: formatMoney(data.summary.paid_total) },
            { label: 'Ventes annulées', value: data.summary.cancelled_count.toLocaleString('fr-FR') },
          ].map(card => (
            <div key={card.label} className="rounded-2xl border border-dark-800/60 bg-dark-900/50 p-4">
              <p className="text-xs text-dark-400">{card.label}</p>
              <p className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Liste */}
      <div className="rounded-2xl border border-dark-800/60 bg-dark-900/50 overflow-hidden">
        {isLoading && !data ? (
          <div className="py-16 flex justify-center"><Loader /></div>
        ) : !data || data.results.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="w-10 h-10 mx-auto mb-3 text-dark-600" />
            <p className="text-sm text-dark-400">
              {hasFilters ? 'Aucune vente ne correspond à ces filtres.' : 'Aucune vente pour le moment.'}
            </p>
          </div>
        ) : (
          <ul className={`divide-y divide-dark-800/60 ${isLoading ? 'opacity-60' : ''}`}>
            {data.results.map(sale => (
              <SaleRow
                key={sale.id}
                sale={sale}
                open={expanded === sale.id}
                onToggle={() => setExpanded(expanded === sale.id ? null : sale.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Pagination */}
      {data && data.count > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-dark-400">
          <div className="flex items-center gap-2">
            <span>Par page</span>
            <select
              value={filters.page_size}
              onChange={e => setFilters(f => ({ ...f, page_size: Number(e.target.value), page: 1 }))}
              className={`${inputClass} py-1.5`}
            >
              {[25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilters(f => ({ ...f, page: page - 1 }))}
              disabled={!data.previous || isLoading}
              className="p-2 rounded-lg border border-dark-700/60 disabled:opacity-40 hover:border-primary-500/50 transition"
              aria-label="Page précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="tabular-nums">Page {page} sur {pageCount}</span>
            <button
              onClick={() => setFilters(f => ({ ...f, page: page + 1 }))}
              disabled={!data.next || isLoading}
              className="p-2 rounded-lg border border-dark-700/60 disabled:opacity-40 hover:border-primary-500/50 transition"
              aria-label="Page suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function SaleRow({ sale, open, onToggle }: { sale: HistorySale; open: boolean; onToggle: () => void }) {
  const status = STATUS_STYLES[sale.status] ?? STATUS_STYLES.open
  const PaymentIcon = PAYMENT_ICONS[sale.payment_method] ?? Wallet
  const SourceIcon = sale.source === 'desktop' ? Monitor : Globe
  const itemsSummary = sale.items.map(item => `${formatQty(item.quantity)} × ${saleItemLabel(item)}`).join(', ')
  // Vente faite hors ligne sur la caisse Windows : arrivée au serveur plus tard.
  const lateArrival = sale.received_at && sale.created_at
    && Math.abs(new Date(sale.received_at).getTime() - new Date(sale.created_at).getTime()) > 5 * 60 * 1000

  return (
    <li>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 hover:bg-dark-800/30 transition flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-white tabular-nums">Vente #{sale.id}</span>
            {sale.number && <span className="text-xs text-dark-400 tabular-nums">Ticket {sale.number}</span>}
            <span className={`text-[11px] px-2 py-0.5 rounded-full border ${status.className}`}>{status.label}</span>
            {sale.changes && sale.changes.some(c => c.kind === 'modified') && (
              <span className="text-[11px] px-2 py-0.5 rounded-full border bg-violet-500/10 text-violet-300 border-violet-500/30">Corrigée</span>
            )}
          </div>
          <p className="text-xs text-dark-400 mt-1">
            {formatDateTime(sale.created_at)} · {sale.cashier_name}
          </p>
          <p className="text-xs text-dark-300 mt-1 truncate">{itemsSummary}</p>
        </div>
        <div className="text-right shrink-0">
          <p className={`font-bold tabular-nums ${sale.status === 'cancelled' ? 'text-dark-500 line-through' : 'text-white'}`}>
            {formatMoney(sale.total_amount)}
          </p>
          <p className="text-xs text-dark-400 mt-1 flex items-center justify-end gap-1">
            <PaymentIcon className="w-3.5 h-3.5" /> {PAYMENT_LABELS[sale.payment_method] ?? sale.payment_method}
          </p>
        </div>
        <ChevronDown className={`w-4 h-4 mt-1 text-dark-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          {/* Informations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <Info label="Date de la vente" value={formatDateTime(sale.created_at)} />
            <Info label="Encaissée par" value={`${sale.cashier_name ?? ''}${sale.cashier_email ? ` (${sale.cashier_email})` : ''}`} />
            <Info label="Caisse" value={sale.cash_register_name ?? ''} />
            <Info
              label="Origine"
              value={<span className="flex items-center gap-1"><SourceIcon className="w-3.5 h-3.5" />{sale.source === 'desktop' ? 'Caisse Windows' : 'Site web ou bot'}</span>}
            />
            {lateArrival && <Info label="Reçue par le serveur le" value={`${formatDateTime(sale.received_at)} (vente hors ligne)`} />}
          </div>

          {/* Articles */}
          <div className="rounded-xl border border-dark-800/60 overflow-x-auto">
            <table className="w-full text-xs min-w-[420px]">
              <thead className="bg-dark-800/40 text-dark-400">
                <tr>
                  <th className="text-left font-medium px-3 py-2">Article</th>
                  <th className="text-right font-medium px-3 py-2">Quantité</th>
                  <th className="text-right font-medium px-3 py-2">Prix unitaire</th>
                  <th className="text-right font-medium px-3 py-2">Sous-total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-800/60 text-dark-200">
                {sale.items.map((item, i) => (
                  <tr key={item.id ?? i}>
                    <td className="px-3 py-2">{saleItemLabel(item)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatQty(item.quantity)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.unit_price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="text-white font-semibold">
                  <td className="px-3 py-2" colSpan={3}>Total</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(sale.total_amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Corrections */}
          {sale.changes && sale.changes.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-dark-300">Corrections</p>
              {sale.changes.map(change => (
                <div key={change.id} className="rounded-xl border border-dark-800/60 p-3 text-xs flex gap-2">
                  {change.kind === 'cancelled'
                    ? <Ban className="w-4 h-4 text-red-400 shrink-0" />
                    : <Pencil className="w-4 h-4 text-violet-300 shrink-0" />}
                  <div className="space-y-0.5">
                    <p className="text-white">
                      {change.kind === 'cancelled' ? 'Annulée' : 'Modifiée'} le {formatDateTime(change.created_at)} par {change.changed_by_name}
                    </p>
                    <p className="text-dark-400">Motif : {change.reason}</p>
                    <p className="text-dark-400 tabular-nums">
                      Total : {formatMoney(change.before.total_amount)} → {change.kind === 'cancelled' ? 'annulée' : formatMoney(change.after.total_amount)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  )
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-dark-800/30 px-3 py-2">
      <p className="text-dark-500">{label}</p>
      <div className="text-dark-200 mt-0.5">{value}</div>
    </div>
  )
}
