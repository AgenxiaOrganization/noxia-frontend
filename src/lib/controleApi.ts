/**
 * Client HTTP dédié à Noxia Contrôle (back-office central, port 8001 en
 * local) — séparé de `api.ts` qui cible chaque instance métier. Gestion 401
 * simple (pas de refresh silencieux : le système n'a qu'un access_token
 * 24h, contrairement au flux client de `api.ts`).
 */

import { clearPlatformSession, getPlatformAuthHeaders, type PlatformLoginResponse } from './platformAuth'

const CONTROLE_BASE_URL =
  process.env.NEXT_PUBLIC_CONTROLE_API_URL ?? 'http://127.0.0.1:8001/api/v1'

export class ControleApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly data: unknown,
  ) {
    super(message)
    this.name = 'ControleApiError'
  }
}

export interface ExpiredTrial {
  company_id: number
  company_name: string
  owner_email: string
  owner_phone: string
  trial_end: string
  days_overdue: number
  status: 'expired' | 'expiring_soon'
  manual_reminder_count: number
  instance_code: string
  instance_name: string
}

export interface RecentPayment {
  company_name: string
  plan_code: string
  plan_name: string
  amount: string
  method: string
  confirmed_at: string
  instance_code: string
  instance_name: string
}

export interface DashboardStats {
  totalCompanies: number
  activeCompanies: number
  totalUsers: number
  mrr: number
  totalRevenue: number
  revenueChange: number
  conversionRate: number
  activationRate: number
  activeCompaniesWithOrders: number
  monthlyOrders: number
  monthlyOrdersChange: number
  commission: number
  commissionRate: number
  /** Revenu direct de la plateforme NOXIA (abonnements Starter/Premium/
   * Business payes via MyPVit ce mois-ci) — distinct de monthlyRevenue,
   * qui est le CA des établissements clients via leurs propres ventes. */
  subscriptionRevenue: number
  subscriptionPaymentsCount: number
  monthlyRevenue: number
  /** CA des établissements clients (Sale), ventilé par période — distinct
   * de subscriptionRevenue (ce que les établissements paient à NOXIA). */
  revenueToday: number
  revenueThisMonth: number
  revenueLastMonth: number
  /** Clé = nom réel du plan (Plan.name), dynamique — plus de catégories
   * figées (essai/decouverte/business/pro) qui perdaient tout plan custom
   * créé par le super-admin. 'Essai' regroupe tous les abonnements en
   * TRIALING quel que soit le plan associé. */
  planDistribution: Record<string, number>
  countryDistribution: Record<string, number>
  serversStats: {
    id: string
    name: string
    companies: number
    users: number
    revenue: number
  }[]
  expiredTrials: ExpiredTrial[]
  recentPayments: RecentPayment[]
  /** 12 derniers mois, du plus ancien au mois en cours, additionnés entre
   * instances. Vide tant qu'aucune instance à jour n'a envoyé son résumé. */
  history?: HistoryMonth[]
}

export interface HistoryMonth {
  /** 'AAAA-MM' */
  month: string
  signups: number
  subscription_payments: number
  /** FCFA entiers */
  subscription_revenue: number
  active_companies: number
  orders: number
  /** FCFA entiers */
  sales_revenue: number
}

export async function platformLogin(
  email: string,
  password: string,
): Promise<PlatformLoginResponse> {
  const res = await fetch(`${CONTROLE_BASE_URL}/auth/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  if (!res.ok) {
    throw new ControleApiError(data.detail ?? 'Erreur de connexion', res.status, data)
  }
  return data as PlatformLoginResponse
}

export async function platformForgotPassword(email: string): Promise<{ detail: string }> {
  const res = await fetch(`${CONTROLE_BASE_URL}/auth/forgot-password/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  const data = await res.json()
  if (!res.ok) {
    throw new ControleApiError(data.detail ?? 'Erreur lors de la demande.', res.status, data)
  }
  return data as { detail: string }
}

export async function platformResetPassword(
  token: string,
  newPassword: string,
): Promise<{ detail: string }> {
  const res = await fetch(`${CONTROLE_BASE_URL}/auth/reset-password/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  })
  const data = await res.json()
  if (!res.ok) {
    const message =
      data.detail ?? data.new_password?.[0] ?? 'Lien de réinitialisation invalide ou expiré.'
    throw new ControleApiError(message, res.status, data)
  }
  return data as { detail: string }
}

export async function fetchControleDashboard(): Promise<DashboardStats> {
  const res = await fetch(`${CONTROLE_BASE_URL}/dashboard/`, {
    headers: getPlatformAuthHeaders(),
  })
  if (res.status === 401) {
    clearPlatformSession()
    throw new ControleApiError('Session expirée', 401, null)
  }
  const data = await res.json()
  if (!res.ok) {
    throw new ControleApiError('Erreur de chargement du tableau de bord', res.status, data)
  }
  return data as DashboardStats
}
