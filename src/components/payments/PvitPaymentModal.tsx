'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Loader2, CheckCircle2, XCircle, ArrowLeft, ExternalLink, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import {
  initiatePvitPayment, getPvitTransactionStatus,
  type Plan, type PvitMethod, type PvitTransaction, type PvitConflict, type BillingPeriod,
} from '@/lib/api/subscription'
import { PaymentMethodLogo } from './PaymentMethodLogo'
import { useWebSockets } from '@/lib/hooks/useWebSockets'
import { ApiError, invalidateApiCache } from '@/lib/api'

/**
 * Modal de paiement MyPVit — composant autonome et reutilisable : ne
 * connait que `plan` en entree et remonte `onSuccess()` une fois le
 * paiement confirme. Deux flux distincts cote MyPVit (voir
 * subscriptions/payments/services.py::initiate_payment cote backend) :
 *
 * - Mobile Money (Airtel/Moov) : POST /rest, confirmation exclusivement
 *   par webhook — ce composant sonde GET .../transactions/{reference}/
 *   jusqu'a SUCCESS/FAILED pendant que le client valide sur son telephone.
 * - Carte (Visa/Mastercard) : POST /link, la reponse contient une URL de
 *   formulaire bancaire PVit — ce composant redirige immediatement le
 *   navigateur vers cette URL (pas de polling, le client quitte la page).
 */

const POLL_INTERVAL_MS = 4000
const POLL_TIMEOUT_MS = 3 * 60 * 1000 // 3 minutes — au-dela, statut incertain (voir doc MyPVit)
// Duree minimale d'affichage du message "preparation de votre espace" une
// fois le paiement confirme — evite un flash trop bref pour etre lu si
// onSuccess() (rechargement de donnees ou navigation cote appelant) est en
// realite quasi instantane.
const FINALIZING_MIN_DISPLAY_MS = 1500

type Step = 'select-method' | 'enter-number' | 'processing' | 'confirm-not-debited' | 'redirecting' | 'success' | 'finalizing' | 'failed' | 'timeout'

const methodOptions: { value: PvitMethod; label: string; hint: string; disabled?: boolean }[] = [
  { value: 'AIRTEL_MONEY', label: 'Airtel Money', hint: 'Paiement mobile' },
  { value: 'MOOV_MONEY', label: 'Moov Money', hint: 'Paiement mobile' },
  { value: 'VISA_MASTERCARD', label: 'Visa / Mastercard', hint: 'Paiement sécurisé par carte' },
]

export default function PvitPaymentModal({
  plan,
  billingPeriod = 'monthly',
  onClose,
  onSuccess,
}: {
  plan: Plan
  billingPeriod?: BillingPeriod
  onClose: () => void
  onSuccess: () => void
}) {
  const displayAmount = billingPeriod === 'yearly' && plan.yearly_price
    ? Number(plan.yearly_price)
    : Number(plan.price)
  const periodSuffix = billingPeriod === 'yearly' ? 'an' : plan.period_label

  const [step, setStep] = useState<Step>('select-method')
  const [method, setMethod] = useState<PvitMethod | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [transaction, setTransaction] = useState<PvitTransaction | null>(null)
  const [failureReason, setFailureReason] = useState('')
  // Paiement précédent resté sans réponse : le client doit vérifier avant de repayer.
  const [unresolved, setUnresolved] = useState<PvitConflict | null>(null)
  // Garde synchrone : deux clics dans la même image passent avant que React
  // ne désactive le bouton. Le serveur refuse de toute façon la deuxième demande.
  const submitting = useRef(false)
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollDeadline = useRef<number>(0)
  const finalizingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Reference suivie (ref pour les callbacks, etat pour ouvrir le WebSocket)
  // et garde-fou contre deux verifications simultanees.
  const pollingRef = useRef<string | null>(null)
  const [pollingReference, setPollingReference] = useState<string | null>(null)
  const checkInFlight = useRef(false)
  const recheckPending = useRef(false)

  useEffect(() => () => {
    if (pollTimer.current) clearInterval(pollTimer.current)
    if (finalizingTimer.current) clearTimeout(finalizingTimer.current)
  }, [])

  const stopPolling = () => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current)
      pollTimer.current = null
    }
    pollingRef.current = null
    setPollingReference(null)
  }

  // Les minuteries d'un onglet en arriere-plan (fenetre masquee, economie
  // d'energie) peuvent ne se declencher qu'une fois par minute : le serveur
  // previent donc l'ecran par WebSocket des que le statut change, et l'on
  // reverifie aussi des que l'onglet redevient visible.
  useWebSockets<{ type: string; reference?: string }>(
    pollingReference ? '/ws/notifications/' : null,
    (data) => {
      if (data.type === 'payment_status' && data.reference && data.reference === pollingRef.current) {
        void checkStatus(data.reference)
      }
    },
  )

  useEffect(() => {
    if (!pollingReference) return
    const onVisible = () => {
      if (document.visibilityState === 'visible' && pollingRef.current) void checkStatus(pollingRef.current)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [pollingReference])

  const startPolling = (reference: string) => {
    pollDeadline.current = Date.now() + POLL_TIMEOUT_MS
    pollingRef.current = reference
    setPollingReference(reference)
    pollTimer.current = setInterval(() => { void checkStatus(reference) }, POLL_INTERVAL_MS)
  }

  async function checkStatus(reference: string) {
    if (pollingRef.current !== reference) return
    if (checkInFlight.current) {
      // Notification arrivee pendant une verification : on reverifie juste apres.
      recheckPending.current = true
      return
    }
    if (Date.now() > pollDeadline.current) {
      stopPolling()
      setStep('timeout')
      return
    }
    checkInFlight.current = true
    try {
      const current = await getPvitTransactionStatus(reference)
      if (pollingRef.current !== reference) return
      setTransaction(current)
      if (current.status === 'success') {
        finishPaid(current.plan_name)
      } else if (current.status === 'failed') {
        stopPolling()
        setFailureReason(current.failure_reason)
        setStep('failed')
      } else if (current.status === 'expired') {
        // Sans réponse définitive : jamais présenté comme un échec certain,
        // un succès tardif reste pris en compte côté serveur.
        stopPolling()
        setStep('timeout')
      }
    } catch (err) {
      console.error('Erreur polling statut paiement', err)
    } finally {
      checkInFlight.current = false
      if (recheckPending.current) {
        recheckPending.current = false
        void checkStatus(reference)
      }
    }
  }

  const handleSelectMethod = (selected: PvitMethod) => {
    if (methodOptions.find((o) => o.value === selected)?.disabled) return
    setMethod(selected)
    if (selected === 'VISA_MASTERCARD') {
      submitPayment(selected, '')
    } else {
      setStep('enter-number')
    }
  }

  const finishPaid = (planName: string) => {
    stopPolling()
    // Abonnement, plan et historique ont change : pas de donnees en cache.
    invalidateApiCache('/subscriptions')
    setStep('success')
    toast.success(`Paiement confirmé : plan ${planName} activé.`)
    // Le paiement est deja acquis a cet instant (confirme par MyPVit/le
    // backend) — le delai restant n'est que la preparation de l'espace
    // cote appelant (rechargement de l'abonnement, parfois une
    // navigation complete). On le dit explicitement pour que l'attente
    // ne soit jamais confondue avec un paiement resté en suspens.
    finalizingTimer.current = setTimeout(() => {
      setStep('finalizing')
      onSuccess()
    }, FINALIZING_MIN_DISPLAY_MS)
  }

  /** Le serveur a refusé une deuxième demande : on reprend celle qui existe. */
  const resumeExisting = (conflict: PvitConflict, selectedMethod: PvitMethod): boolean => {
    const existing = conflict.transaction
    if (conflict.code === 'previous_unresolved') {
      setUnresolved(conflict)
      setStep('confirm-not-debited')
      return true
    }
    if (!existing) return false
    setTransaction(existing)
    if (conflict.code === 'already_paid') {
      finishPaid(existing.plan_name)
      return true
    }
    toast.info(conflict.detail)
    if (existing.redirect_url && selectedMethod === 'VISA_MASTERCARD'
      && existing.plan_name === plan.name && existing.billing_period === billingPeriod) {
      // Même formulaire bancaire, donc même transaction : jamais un deuxième paiement.
      setStep('redirecting')
      window.location.href = existing.redirect_url
      return true
    }
    startPolling(existing.merchant_reference)
    return true
  }

  const submitPayment = async (selectedMethod: PvitMethod, number: string, confirmNotDebited = false) => {
    if (submitting.current) return
    submitting.current = true
    setIsSubmitting(true)
    setStep('processing')
    try {
      const created = await initiatePvitPayment(plan.code, selectedMethod, number, billingPeriod, confirmNotDebited)
      setTransaction(created)
      if (created.detail) {
        // 202 : transmission incertaine — la demande a peut-être atteint le téléphone.
        toast.info(created.detail)
      }
      if (selectedMethod === 'VISA_MASTERCARD') {
        if (!created.redirect_url) {
          throw new Error("Le lien de paiement carte n'a pas pu être généré.")
        }
        setStep('redirecting')
        window.location.href = created.redirect_url
        return
      }
      startPolling(created.merchant_reference)
    } catch (err) {
      console.error(err)
      if (err instanceof ApiError && err.statusCode === 409 && resumeExisting(err.data as PvitConflict, selectedMethod)) return
      toast.error(err instanceof ApiError || !(err instanceof TypeError)
        ? (err instanceof Error ? err.message : "Erreur lors de l'initiation du paiement.")
        // Réseau coupé : on ignore si la demande est partie. Le serveur, lui, le saura.
        : 'Connexion interrompue : votre demande est peut-être déjà partie. Réessayez sans crainte, vous ne serez pas débité deux fois.')
      setStep(selectedMethod === 'VISA_MASTERCARD' ? 'select-method' : 'enter-number')
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  const handleSubmitNumber = (e: React.FormEvent) => {
    e.preventDefault()
    if (!method || !phoneNumber.trim()) return
    submitPayment(method, phoneNumber.trim())
  }

  const handleRetry = () => {
    stopPolling()
    setTransaction(null)
    setFailureReason('')
    setUnresolved(null)
    setStep('select-method')
    setMethod(null)
  }

  const isBlocking = step === 'processing' || step === 'redirecting'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={isBlocking ? undefined : onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl p-7 sm:p-8"
        style={{ background: '#1e293b', border: '1px solid #334155', boxShadow: '0 25px 60px -15px rgba(0,0,0,0.5)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-white">Payer l'abonnement</h2>
            <p className="text-sm mt-0.5" style={{ color: '#94a3b8' }}>
              {plan.name} — <span className="font-semibold" style={{ color: '#a5b4fc' }}>{displayAmount.toLocaleString()} FCFA</span>/{periodSuffix}
            </p>
          </div>
          {!isBlocking && (
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 transition" style={{ color: '#94a3b8' }}>
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {step === 'select-method' && (
          <div className="space-y-3">
            <p className="text-sm mb-3" style={{ color: '#94a3b8' }}>Choisissez un moyen de paiement</p>
            {methodOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleSelectMethod(opt.value)}
                disabled={opt.disabled}
                className="w-full flex items-center gap-4 p-4 rounded-xl border transition"
                style={{
                  borderColor: '#334155',
                  opacity: opt.disabled ? 0.5 : 1,
                  cursor: opt.disabled ? 'not-allowed' : 'pointer',
                }}
                onMouseEnter={(e) => {
                  if (!opt.disabled) e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
                }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
              >
                <div className="w-24 h-14 rounded-xl flex items-center justify-center shrink-0 px-3" style={{ background: 'white' }}>
                  <PaymentMethodLogo method={opt.value} className="h-8" />
                </div>
                <div className="text-left flex-1">
                  <p className="text-base font-semibold text-white">{opt.label}</p>
                  <p className="text-xs mt-0.5" style={{ color: opt.disabled ? '#f59e0b' : '#64748b' }}>{opt.hint}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 'enter-number' && method && (
          <form onSubmit={handleSubmitNumber} className="space-y-4">
            <button
              type="button"
              onClick={() => setStep('select-method')}
              className="flex items-center gap-1.5 text-sm transition hover:text-white"
              style={{ color: '#94a3b8' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Changer de moyen
            </button>

            <div className="flex items-center gap-3 p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid #334155' }}>
              <div className="w-16 h-10 rounded-lg flex items-center justify-center shrink-0 px-2" style={{ background: 'white' }}>
                <PaymentMethodLogo method={method} className="h-6" />
              </div>
              <p className="text-sm font-medium text-white">{methodOptions.find((o) => o.value === method)?.label}</p>
            </div>

            <div>
              <label className="block text-sm mb-2" style={{ color: '#94a3b8' }}>
                Numéro de téléphone
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Ex: 066123456"
                autoFocus
                className="w-full rounded-xl px-4 py-3.5 text-white text-base outline-none transition"
                style={{ background: 'rgba(51, 65, 85, 0.5)', border: '1px solid #334155' }}
                required
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !phoneNumber.trim()}
              className="w-full py-3.5 rounded-xl text-white text-base font-semibold transition disabled:opacity-50 flex items-center justify-center gap-2 hover:brightness-110"
              style={{ background: '#4f46e5', boxShadow: '0 10px 25px -5px rgba(99, 102, 241, 0.3)' }}
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Payer {displayAmount.toLocaleString()} FCFA
            </button>
          </form>
        )}

        {step === 'processing' && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#818cf8' }} />
            <p className="text-sm font-medium text-white">
              {transaction ? 'En attente de confirmation…' : 'Initiation du paiement…'}
            </p>
            <p className="text-xs max-w-xs" style={{ color: '#94a3b8' }}>
              Validez la transaction depuis votre téléphone (code PIN opérateur).
            </p>
          </div>
        )}

        {step === 'confirm-not-debited' && unresolved && method && (
          <div className="flex flex-col items-center text-center py-6 gap-3">
            <AlertTriangle className="w-12 h-12" style={{ color: '#f59e0b' }} />
            <p className="text-base font-semibold text-white">Avez-vous déjà été débité ?</p>
            <p className="text-sm max-w-sm" style={{ color: '#cbd5e1' }}>{unresolved.detail}</p>
            {unresolved.transaction && (
              <p className="text-xs" style={{ color: '#94a3b8' }}>
                Référence à communiquer au support : <span className="font-mono text-white">{unresolved.transaction.merchant_reference}</span>
              </p>
            )}
            <div className="flex flex-col w-full gap-2 mt-3">
              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl text-sm font-semibold text-white"
                style={{ background: '#4f46e5' }}
              >
                J&apos;ai été débité, ou je ne suis pas sûr : j&apos;attends
              </button>
              <button
                onClick={() => submitPayment(method, phoneNumber.trim(), true)}
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl text-sm font-medium"
                style={{ border: '1px solid #334155', color: '#cbd5e1' }}
              >
                J&apos;ai vérifié, je n&apos;ai pas été débité : payer
              </button>
            </div>
          </div>
        )}

        {step === 'redirecting' && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <ExternalLink className="w-10 h-10" style={{ color: '#818cf8' }} />
            <p className="text-sm font-medium text-white">Redirection vers le paiement sécurisé…</p>
            <p className="text-xs max-w-xs" style={{ color: '#94a3b8' }}>
              Vous allez être redirigé vers le formulaire bancaire de PVit pour finaliser votre paiement par carte.
            </p>
          </div>
        )}

        {step === 'success' && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <CheckCircle2 className="w-12 h-12" style={{ color: '#22c55e' }} />
            <p className="text-sm font-semibold text-white">Paiement confirmé !</p>
            <p className="text-xs" style={{ color: '#94a3b8' }}>Le plan {plan.name} est maintenant actif.</p>
          </div>
        )}

        {step === 'finalizing' && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: '#818cf8' }} />
            <p className="text-sm font-semibold text-white">Configuration de votre espace…</p>
            <p className="text-xs max-w-xs" style={{ color: '#94a3b8' }}>
              Votre paiement est confirmé, ne vous inquiétez pas. Nous préparons votre tableau de bord,
              un instant…
            </p>
          </div>
        )}

        {(step === 'failed' || step === 'timeout') && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <XCircle className="w-12 h-12" style={{ color: '#ef4444' }} />
            <p className="text-sm font-semibold text-white">
              {step === 'failed' ? 'Paiement échoué' : 'Statut incertain'}
            </p>
            <p className="text-xs max-w-xs" style={{ color: '#94a3b8' }}>
              {step === 'failed'
                ? failureReason || 'La transaction a été refusée ou annulée.'
                : "Nous n'avons pas reçu de confirmation à temps. Si vous avez validé sur votre téléphone, votre abonnement s'activera tout seul : ne payez pas une deuxième fois."}
            </p>
            <div className="flex gap-2 mt-2">
              <button
                onClick={handleRetry}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white"
                style={{ background: '#4f46e5' }}
              >
                Réessayer
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-medium"
                style={{ border: '1px solid #334155', color: '#94a3b8' }}
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
