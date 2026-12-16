import { ApiError, get, post, put, patch, del } from '../api'
import type { ApiClient } from '../superAdminClient'
import { getAuthHeaders } from '../auth'

export interface CashRegister {
  id: number
  name: string
  is_active: boolean
}

export interface SaleItem {
  id?: number
  product: number
  product_name?: string
  product_category?: string
  quantity: string
  unit_price: string
  subtotal?: string
  formula?: number | null
  /** Nom de la formule au moment de la vente (conservé même si elle est supprimée depuis). */
  formula_name?: string
  formula_count?: number
  /** Plat composé : options choisies, figées au moment de la vente. */
  options?: { id: number; group: string; name: string; extra_price: string }[]
}

/** Libellé d'une ligne de ticket : « Régab 65cl (2 x Pack 3) » pour une vente par formule,
 *  « Poulet braisé (Frites) » pour un plat avec accompagnement. */
export function saleItemLabel(item: SaleItem): string {
  const name = item.product_name || 'Produit'
  if (item.formula_name) return `${name} (${item.formula_count ?? 1} x ${item.formula_name})`
  return item.options?.length ? `${name} (${item.options.map(o => o.name).join(', ')})` : name
}

/** Correction d'une vente encaissée : qui, quand, pourquoi, et l'état avant / après. */
export interface SaleChange {
  id: number
  kind: 'modified' | 'cancelled'
  reason: string
  changed_by_name: string
  before: { total_amount: string }
  after: { total_amount: string }
  created_at: string
}

/** Lignes voulues : `id` garde une ligne existante à son prix, `product` en ajoute une. */
export interface SaleModification {
  reason: string
  payment_method?: Sale['payment_method']
  items?: { id?: number; product?: number; formula?: number; options?: number[]; quantity: string }[]
}

/** Rôles autorisés à corriger une vente (contrôlé par le serveur, voir sales/views.py). */
export const canCorrectSales = (role: string | undefined) =>
  ['administrateur', 'gerant'].includes(role ?? '')

export interface Sale {
  id: number
  cash_register: number
  cash_register_name?: string
  cashier: number
  cashier_name?: string
  status: 'open' | 'paid' | 'cancelled'
  payment_method: 'cash' | 'mobile_money' | 'card' | 'other'
  total_amount: string
  items: SaleItem[]
  changes?: SaleChange[]
  created_at?: string
  updated_at?: string
}

export interface PreOrderItem {
  id: number
  product: number
  product_name?: string
  quantity: string
  unit_price: string
  subtotal?: string
  formula?: number | null
  formula_name?: string
  formula_count?: number
}

/** « 2 × Pack 3 (Régab 65cl) » pour une formule, sinon « 3 × Régab 65cl ». */
export function preOrderItemLabel(item: PreOrderItem): string {
  const name = item.product_name || 'Produit'
  if (item.formula_name) return `${item.formula_count ?? 1} × ${item.formula_name} (${name})`
  return `${parseFloat(item.quantity)} × ${name}`
}

export interface PreOrder {
  id: number
  customer_name: string
  customer_phone: string
  requested_for: string
  note: string
  status: 'pending' | 'processed' | 'expired' | 'cancelled'
  total_amount: string
  expires_at: string
  items: PreOrderItem[]
  sale: number | null
  processed_by_name: string | null
  processed_at: string | null
  created_at: string
  updated_at: string
}

/** Échec dont on ignore s'il a eu lieu avant ou après l'enregistrement : réseau
 * coupé ou erreur serveur. Un refus (4xx) est certain, inutile de réessayer. */
export function isUncertain(err: unknown): boolean {
  return err instanceof ApiError ? err.statusCode >= 500 : err instanceof TypeError
}

/** Identifiant unique d'un encaissement (randomUUID exige HTTPS ou localhost). */
export function newReference(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Voir `catalog.ts` : meme principe d'injection de client, pour que
 * `super-admin` reutilise cette logique sans la dupliquer.
 */
export function createSalesApi(client: ApiClient) {
  return {
    // Cash Registers
    getCashRegisters: () => client.get<CashRegister[]>('/sales/cash-registers/'),
    createCashRegister: (data: Partial<CashRegister>) => client.post<CashRegister>('/sales/cash-registers/', data),
    updateCashRegister: (id: number, data: Partial<CashRegister>) => client.put<CashRegister>(`/sales/cash-registers/${id}/`, data as any),
    deleteCashRegister: (id: number) => client.del<void>(`/sales/cash-registers/${id}/`),

    // Sales
    /** Ventes, filtrées en base sur une période : sans période, tout l'historique (lent).
     *  Sans les ventes annulées, sauf `includeCancelled` : elles ne comptent dans aucun total. */
    getSales: async (range?: { from?: Date; to?: Date; includeCancelled?: boolean }): Promise<Sale[]> => {
      const params = new URLSearchParams()
      if (range?.from) params.set('date_from', range.from.toISOString())
      if (range?.to) params.set('date_to', range.to.toISOString())
      const query = params.toString() ? `?${params}` : ''
      const res = await client.get<{ results: Sale[] } | Sale[]>(`/sales/${query}`)
      const sales = Array.isArray(res) ? res : res.results ?? []
      return range?.includeCancelled ? sales : sales.filter(s => s.status !== 'cancelled')
    },
    createSale: (data: Partial<Sale>) => client.post<Sale>('/sales/', data as any),
    /** Encaissement qui résiste à une coupure : `client_reference` (généré une fois par
     * la caisse) est renvoyé tel quel à chaque essai, le serveur ne crée qu'une vente. */
    createSaleOnce: async (data: Partial<Sale> & { client_reference: string }): Promise<Sale> => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await client.post<Sale>('/sales/', data as any)
        } catch (err) {
          if (!isUncertain(err) || attempt >= 2) throw err
          await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)))
        }
      }
    },
    modifySale: (id: number, data: SaleModification) => client.post<Sale>(`/sales/${id}/modify/`, data as any),
    cancelSale: (id: number, data: { reason: string; restock: boolean }) => client.post<Sale>(`/sales/${id}/cancel/`, data),

    // Commandes en ligne (file d'attente, menu QR public)
    getPreOrders: async (): Promise<PreOrder[]> => {
      const res = await client.get<{ results: PreOrder[] } | PreOrder[]>('/sales/preorders/')
      return Array.isArray(res) ? res : res.results ?? []
    },
    processPreOrder: (id: number) => client.post<PreOrder>(`/sales/preorders/${id}/process/`, {}),
    cancelPreOrder: (id: number) => client.post<PreOrder>(`/sales/preorders/${id}/cancel/`, {}),
  }
}

const defaultSalesApi = createSalesApi({ get, post, put, patch, del })

export const {
  getCashRegisters, createCashRegister, updateCashRegister, deleteCashRegister,
  getSales, createSale, createSaleOnce, modifySale, cancelSale,
  getPreOrders, processPreOrder, cancelPreOrder,
} = defaultSalesApi

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/api/v1'

async function downloadBlob(url: string, headers: Record<string, string>, filename: string, errorMessage: string): Promise<void> {
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(errorMessage)
  const blob = await res.blob()
  const objUrl = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(objUrl)
}

/**
 * Telechargements binaires (PDF/Excel) : pas de client ApiClient ici (parse
 * toujours en JSON), donc URL + headers explicites. `target` permet a
 * super-admin de cibler le proxy (voir superAdminClient.getProxyDownloadTarget)
 * au lieu de l'instance directe, sans dupliquer cette logique.
 */
export async function downloadSalesReportPDF(period: string = 'semaine', target?: { url: string; headers: Record<string, string> }): Promise<void> {
  await downloadBlob(
    target?.url ?? `${BASE_URL}/sales/reports/pdf/?period=${encodeURIComponent(period)}`,
    target?.headers ?? getAuthHeaders(),
    `rapport_ventes_${period}.pdf`,
    'Échec du téléchargement du rapport de ventes PDF.',
  )
}

export async function downloadSalesReportExcel(period: string = 'semaine', target?: { url: string; headers: Record<string, string> }): Promise<void> {
  await downloadBlob(
    target?.url ?? `${BASE_URL}/sales/reports/excel/?period=${encodeURIComponent(period)}`,
    target?.headers ?? getAuthHeaders(),
    `rapport_ventes_${period}.xlsx`,
    'Échec du téléchargement du rapport de ventes Excel.',
  )
}

/** Historique des ventes (GET /sales/history/) : une page, les totaux de la sélection
 *  et, pour l'administrateur et le gérant, la liste des personnes qui ont encaissé. */
export interface SaleHistoryFilters {
  page?: number
  page_size?: number
  date_from?: string
  date_to?: string
  status?: string
  payment_method?: string
  source?: string
  cashier?: string
  q?: string
}

export interface SaleHistoryPage {
  count: number
  next: string | null
  previous: string | null
  results: (Sale & { number?: string; source?: 'web' | 'desktop'; received_at?: string | null; cashier_email?: string })[]
  summary: { count: number; paid_count: number; paid_total: string | number; cancelled_count: number }
  sees_all: boolean
  cashiers?: { id: number; name: string }[]
}

export function getSalesHistory(filters: SaleHistoryFilters): Promise<SaleHistoryPage> {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  })
  return get<SaleHistoryPage>(`/sales/history/?${params.toString()}`, { skipCache: true })
}
