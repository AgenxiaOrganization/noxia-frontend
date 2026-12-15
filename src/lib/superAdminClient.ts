/**
 * Client HTTP pour les appels du super-admin vers les donnees d'ETABLISSEMENT
 * (produits, stock, ventes...) d'une instance choisie. Contrairement a
 * `controleApi.ts` (qui parle a Noxia Controle lui-meme), ces requetes sont
 * relayees par Noxia Controle vers l'instance metier concernee : le token
 * RS256 du compte plateforme n'est jamais envoye a l'instance, seule Noxia
 * Controle connait la cle API de l'instance (voir noxia-backoffice/proxy).
 *
 * Meme forme (`get/post/put/patch/del`) que `lib/api.ts` afin que les
 * modules `lib/api/*.ts` (catalog, inventory...) puissent accepter ce client
 * en injection plutot que d'etre dupliques pour le super-admin.
 */

import { getPlatformAuthHeaders, clearPlatformSession, getPlatformUser } from './platformAuth'

const CONTROLE_BASE_URL =
  process.env.NEXT_PUBLIC_CONTROLE_API_URL ?? 'http://127.0.0.1:8001/api/v1'

export class SuperAdminApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly data: unknown,
  ) {
    super(message)
    this.name = 'SuperAdminApiError'
  }
}

export interface ProxyCompany {
  id: number
  name: string
  type: string
  country: string
  is_active: boolean
  messaging_code: string
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) return {} as T
  if (res.status === 401) {
    clearPlatformSession()
    throw new SuperAdminApiError('Session expirée', 401, null)
  }

  const text = await res.text()
  const data = text ? JSON.parse(text) : {}

  if (!res.ok) {
    const message =
      (data as Record<string, unknown>)?.detail as string ?? 'Une erreur est survenue.'
    throw new SuperAdminApiError(message, res.status, data)
  }

  return data as T
}

/** Ajoute `company_id` à un chemin donné, en préservant une query existante. */
function withCompanyId(path: string, companyId: number): string {
  const separator = path.includes('?') ? '&' : '?'
  return `${path}${separator}company_id=${companyId}`
}

/**
 * Fabrique un client `{ get, post, put, patch, del }` scopé sur l'instance ET
 * l'établissement choisis — chaque requête cible explicitement `companyId`
 * puisque le compte plateforme n'a pas de Membership sur l'instance distante.
 */
export function createSuperAdminClient(instanceCode: string, companyId: number) {
  const base = `${CONTROLE_BASE_URL}/proxy/${instanceCode}`

  return {
    // `_options` : meme signature que lib/api.ts (ce client n'a pas de cache).
    get: <T>(path: string, _options?: { skipCache?: boolean }) =>
      fetch(`${base}${withCompanyId(path, companyId)}`, { headers: getPlatformAuthHeaders() }).then(res => parseResponse<T>(res)),

    post: <T>(path: string, body: Record<string, unknown>) =>
      fetch(`${base}${withCompanyId(path, companyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getPlatformAuthHeaders() },
        body: JSON.stringify(body),
      }).then(res => parseResponse<T>(res)),

    put: <T>(path: string, body: Record<string, unknown>) =>
      fetch(`${base}${withCompanyId(path, companyId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getPlatformAuthHeaders() },
        body: JSON.stringify(body),
      }).then(res => parseResponse<T>(res)),

    patch: <T>(path: string, body: Record<string, unknown>) =>
      fetch(`${base}${withCompanyId(path, companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getPlatformAuthHeaders() },
        body: JSON.stringify(body),
      }).then(res => parseResponse<T>(res)),

    del: <T>(path: string) =>
      fetch(`${base}${withCompanyId(path, companyId)}`, {
        method: 'DELETE',
        headers: getPlatformAuthHeaders(),
      }).then(res => parseResponse<T>(res)),
  }
}

export type ApiClient = ReturnType<typeof createSuperAdminClient>

/** Liste les établissements actifs d'une instance, pour le sélecteur d'établissement. */
export async function listInstanceCompanies(instanceCode: string): Promise<ProxyCompany[]> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/companies/proxy-list/`, {
    headers: getPlatformAuthHeaders(),
  })
  return parseResponse<ProxyCompany[]>(res)
}

export interface ProxyCompanyDetail {
  id: number
  name: string
  type: string
  address: string
  phone: string
  country: string
  is_active: boolean
  verification_status: 'incomplete' | 'pending' | 'verified' | 'rejected'
  created_at: string
  owner_email: string
  owner_phone: string
  subscription: {
    status: 'trialing' | 'active' | 'expired' | 'canceled'
    plan_name: string
    plan_code: string
    trial_end: string | null
    created_at: string
    current_period_start: string | null
    current_period_end: string | null
    billing_period: 'monthly' | 'yearly' | null
  } | null
  users_count: number
  products_count: number
  monthly_revenue: string
  monthly_orders: number
  documents_count: number
  /** Identifiant à 10 caractères de l'établissement (lie le bot WhatsApp/
   * Telegram), affiché masqué dans le Topbar client — voir
   * companies.models.Company.messaging_code côté noxia-backend. */
  messaging_code: string
  is_suspended: boolean
  suspended_at: string | null
  suspended_reason: string
  suspension_allowed_modules: string[]
}

export type SuspensionModule = 'documents' | 'parametres' | 'abonnement'

export interface CompanySuspensionState {
  id: number
  name: string
  is_suspended: boolean
  suspended_at: string | null
  suspended_reason: string
  suspension_allowed_modules: string[]
}

/** Liste complète (toutes, pas seulement actives) des entreprises d'une
 * instance avec agrégats réels — pour super-admin/entreprises. Pas de
 * `company_id` : cet endpoint liste justement TOUTES les entreprises. */
export async function listInstanceCompaniesDetailed(instanceCode: string): Promise<ProxyCompanyDetail[]> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/companies/proxy-detail-list/`, {
    headers: getPlatformAuthHeaders(),
  })
  return parseResponse<ProxyCompanyDetail[]>(res)
}

/**
 * Cree une notification manuelle dans l'espace du gerant (relance d'essai
 * depuis le dashboard super-admin) — voir InstanceProxyNotificationCreateView
 * cote noxia-backend. Visible par toute l'entreprise, comme les autres
 * notifications du systeme (stock, ventes...).
 */
export async function sendManualNotification(
  instanceCode: string,
  companyId: number,
  payload: { category: 'notification' | 'alert'; type: string; title: string; message: string; link?: string },
): Promise<void> {
  await createSuperAdminClient(instanceCode, companyId).post('/notifications/proxy-create/', payload)
}

/**
 * URL + headers pour un telechargement binaire (PDF/Excel) via le proxy —
 * utilise par les fonctions de `lib/api/*.ts` qui font un fetch direct
 * plutot que de passer par `createSuperAdminClient` (reponse non-JSON).
 */
export function getProxyDownloadTarget(instanceCode: string, companyId: number, path: string) {
  return {
    url: `${CONTROLE_BASE_URL}/proxy/${instanceCode}${withCompanyId(path, companyId)}`,
    headers: getPlatformAuthHeaders(),
  }
}

export interface ProxyVerificationDocument {
  id: number
  company_id: number
  company_name: string
  document_type: string
  document_type_display: string
  file: string
  status: 'pending' | 'approved' | 'rejected'
  rejection_reason: string
  created_at: string
}

/** Documents KYB en attente de revue (toutes entreprises de l'instance) —
 * alimente la page super-admin/verifications et le compteur de la cloche. */
export async function listInstancePendingVerifications(instanceCode: string): Promise<ProxyVerificationDocument[]> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/companies/proxy-pending-verifications/`, {
    headers: getPlatformAuthHeaders(),
  })
  return parseResponse<ProxyVerificationDocument[]>(res)
}

/** Approuve un document KYB — certifie automatiquement l'entreprise des que
 * tous les documents requis sont approuves (voir approve_verification_document
 * cote noxia-backend). `companyId` sert uniquement au ciblage du proxy. */
export async function approveVerificationDocument(instanceCode: string, companyId: number, documentId: number): Promise<ProxyVerificationDocument> {
  return createSuperAdminClient(instanceCode, companyId).post<ProxyVerificationDocument>(`/companies/me/documents/${documentId}/approve/`, {})
}

/** Rejette un document KYB avec motif obligatoire — le responsable pourra le re-televerser. */
export async function rejectVerificationDocument(instanceCode: string, companyId: number, documentId: number, reason: string): Promise<ProxyVerificationDocument> {
  return createSuperAdminClient(instanceCode, companyId).post<ProxyVerificationDocument>(`/companies/me/documents/${documentId}/reject/`, { reason })
}

/**
 * Suspend un établissement : bloque l'accès du gérant sauf sur les modules
 * explicitement laissés actifs (voir companies.permissions._check_company_suspended
 * côté noxia-backend). Réservé au rôle super_admin — un compte admin reçoit
 * un 403 avant même d'atteindre l'instance (voir proxy/permissions.py
 * ADMIN_FORBIDDEN_ROUTES côté noxia-backoffice).
 */
export async function suspendCompany(
  instanceCode: string,
  companyId: number,
  payload: { reason: string; allowedModules: SuspensionModule[] },
): Promise<CompanySuspensionState> {
  const adminEmail = getPlatformUser()?.email ?? ''
  return createSuperAdminClient(instanceCode, companyId).patch<CompanySuspensionState>(
    `/companies/${companyId}/deactivate/`,
    { reason: payload.reason, allowed_modules: payload.allowedModules, admin_email: adminEmail },
  )
}

/** Lève une suspension précédemment posée par suspendCompany. */
export async function reactivateCompany(instanceCode: string, companyId: number): Promise<CompanySuspensionState> {
  const adminEmail = getPlatformUser()?.email ?? ''
  return createSuperAdminClient(instanceCode, companyId).patch<CompanySuspensionState>(
    `/companies/${companyId}/activate/`, { admin_email: adminEmail },
  )
}

/**
 * Supprime DÉFINITIVEMENT un établissement et déclenche le téléchargement de
 * l'export Excel complet renvoyé dans la même réponse HTTP (voir
 * delete_company_completely côté noxia-backend) — aucune copie n'est
 * conservée côté serveur. Ne passe pas par `createSuperAdminClient` (réponse
 * binaire, pas JSON), même pattern que les exports existants
 * (getProxyDownloadTarget).
 */
export async function deleteCompanyPermanently(
  instanceCode: string,
  companyId: number,
  companyName: string,
): Promise<void> {
  const adminEmail = getPlatformUser()?.email ?? ''
  const { url, headers } = getProxyDownloadTarget(
    instanceCode, companyId, `/companies/${companyId}/?admin_email=${encodeURIComponent(adminEmail)}`,
  )

  const response = await fetch(url, { method: 'DELETE', headers })
  if (response.status === 401) {
    clearPlatformSession()
    throw new SuperAdminApiError('Session expirée', 401, null)
  }
  if (!response.ok) {
    throw new SuperAdminApiError('Erreur lors de la suppression de l\'établissement.', response.status, null)
  }

  const blob = await response.blob()
  const objectUrl = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  const safeName = companyName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'etablissement'
  link.download = `NOXIA_Export_Suppression_${safeName}_${companyId}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(objectUrl)
}

export interface ProxyPaymentReview {
  id: number
  merchant_reference: string
  /** Identifiant MyPVit (PAY…) : à rechercher sur le tableau de bord MyPVit. */
  pvit_transaction_id: string
  company_id: number
  company_name: string
  plan_name: string
  method: string
  method_display: string
  amount: string
  status: 'initiating' | 'pending' | 'success' | 'failed' | 'ambiguous' | 'expired'
  status_display: string
  review_reason: string
  failure_reason: string
  callback_received: boolean
  created_at: string
  last_checked_at: string | null
}

/** Paiements d'abonnement de l'instance à examiner (rappel perdu, Check
 * Status qui ne retrouve pas la transaction...) — page super-admin/paiements.
 * Jamais le numéro du client (voir PvitReviewSerializer côté noxia-backend). */
export async function listInstancePaymentReviews(instanceCode: string): Promise<ProxyPaymentReview[]> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/subscriptions/mypvit/review/`, {
    headers: getPlatformAuthHeaders(),
  })
  return parseResponse<ProxyPaymentReview[]>(res)
}

/** Retire un paiement de la liste à examiner (super-admin seulement). Rien
 * n'est supprimé : le statut ne change pas et un succès tardif reste accepté. */
export async function closeInstancePaymentReview(instanceCode: string, reference: string, note: string): Promise<void> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/subscriptions/mypvit/review/${reference}/close/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getPlatformAuthHeaders() },
    body: JSON.stringify({ note }),
  })
  await parseResponse<unknown>(res)
}

/** Confirme un paiement vérifié sur le tableau de bord MyPVit (super-admin
 * seulement, voir ADMIN_FORBIDDEN_ROUTES). `confirmedAmount` = montant lu sur
 * MyPVit : inférieur au dû, le paiement reste à examiner sans prolonger. */
export async function confirmInstancePayment(
  instanceCode: string, reference: string, confirmedAmount: string, note: string,
): Promise<{ outcome: string; transaction: ProxyPaymentReview }> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/subscriptions/mypvit/review/${reference}/confirm/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getPlatformAuthHeaders() },
    body: JSON.stringify({ confirmed_amount: confirmedAmount, note }),
  })
  return parseResponse<{ outcome: string; transaction: ProxyPaymentReview }>(res)
}

/** Cachet de l'éditeur de la plateforme (AGENXIA), imprimé en bas de tous
 * les PDF générés par l'instance. Modification réservée au super-admin. */
export interface PlatformStamp {
  has_stamp: boolean
  /** data URI de l'image, ou null */
  image: string | null
  updated_at: string | null
  updated_by: string
}

export async function getInstanceStamp(instanceCode: string): Promise<PlatformStamp> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/platform/stamp/`, {
    headers: getPlatformAuthHeaders(),
  })
  return parseResponse<PlatformStamp>(res)
}

export async function uploadInstanceStamp(instanceCode: string, file: File): Promise<PlatformStamp> {
  const formData = new FormData()
  formData.append('image', file)
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/platform/stamp/`, {
    method: 'PUT', headers: getPlatformAuthHeaders(), body: formData,
  })
  return parseResponse<PlatformStamp>(res)
}

export async function deleteInstanceStamp(instanceCode: string): Promise<void> {
  const res = await fetch(`${CONTROLE_BASE_URL}/proxy/${instanceCode}/platform/stamp/`, {
    method: 'DELETE', headers: getPlatformAuthHeaders(),
  })
  await parseResponse<unknown>(res)
}
