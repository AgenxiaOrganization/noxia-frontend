'use client'

import { useEffect, useRef, useState } from 'react'
import { Stamp, Upload, Trash2, Loader2, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { getPlatformUser } from '@/lib/platformAuth'
import {
  deleteInstanceStamp, getInstanceStamp, uploadInstanceStamp, type PlatformStamp,
} from '@/lib/superAdminClient'
import Loader from '@/components/ui/Loader'

const MAX_BYTES = 2 * 1024 * 1024

/** Cachet AGENXIA : imprimé en bas de tous les PDF générés par l'instance
 * (factures d'abonnement, factures et reçus de vente, fiches de paie, bilans,
 * rapports). Facultatif : sans cachet, les documents restent inchangés. */
export default function PlatformStampSection({ instanceCode, instanceName }: { instanceCode: string; instanceName: string }) {
  const [stamp, setStamp] = useState<PlatformStamp | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => setIsSuperAdmin(getPlatformUser()?.role === 'super_admin'), [])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    getInstanceStamp(instanceCode)
      .then((s) => { if (!cancelled) setStamp(s) })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Impossible de charger le cachet.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [instanceCode])

  const onFile = async (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      toast.error('Envoyez une image PNG (fond transparent conseillé) ou JPEG.')
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error('Image trop lourde : 2 Mo au maximum.')
      return
    }
    setIsBusy(true)
    try {
      setStamp(await uploadInstanceStamp(instanceCode, file))
      toast.success('Cachet enregistré : il apparaîtra sur les prochains documents.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur lors de l'envoi du cachet.")
    } finally {
      setIsBusy(false)
    }
  }

  const onDelete = async () => {
    if (!window.confirm('Retirer le cachet ? Les prochains documents sortiront sans cachet.')) return
    setIsBusy(true)
    try {
      await deleteInstanceStamp(instanceCode)
      setStamp({ has_stamp: false, image: null, updated_at: null, updated_by: '' })
      toast.success('Cachet retiré.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erreur lors du retrait du cachet.')
    } finally {
      setIsBusy(false)
    }
  }

  if (isLoading) return <Loader />

  return (
    <div className="rounded-xl border p-4 space-y-4" style={{ background: '#1e293b', borderColor: '#334155' }}>
      <div>
        <h3 className="font-semibold text-sm text-white flex items-center gap-2">
          <Stamp className="w-4 h-4" style={{ color: '#818cf8' }} />
          Cachet AGENXIA — {instanceName}
        </h3>
        <p className="text-xs mt-1" style={{ color: '#94a3b8' }}>
          Imprimé en bas de tous les documents PDF de la plateforme : factures d&apos;abonnement, factures et reçus
          de vente, fiches de paie, bilans et rapports. Facultatif : sans cachet, les documents restent comme avant.
        </p>
      </div>

      {error && <div className="p-3 rounded-lg text-sm" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#f87171' }}>{error}</div>}

      <div className="grid gap-4 md:grid-cols-[1fr_1.2fr] items-start">
        <div className="rounded-lg p-4 flex items-center justify-center min-h-[160px]" style={{ background: '#ffffff' }}>
          {stamp?.image ? (
            // Aperçu sur fond blanc, comme sur le document.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={stamp.image} alt="Cachet AGENXIA actuel" className="max-h-36 max-w-full object-contain" />
          ) : (
            <p className="text-sm text-center" style={{ color: '#64748b' }}>Aucun cachet pour le moment.</p>
          )}
        </div>

        <div className="space-y-3">
          {stamp?.has_stamp && stamp.updated_at && (
            <p className="text-xs" style={{ color: '#94a3b8' }}>
              Mis à jour le {new Date(stamp.updated_at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
              {stamp.updated_by ? ` par ${stamp.updated_by}` : ''}.
            </p>
          )}
          <ul className="text-xs space-y-1 list-disc pl-4" style={{ color: '#cbd5e1' }}>
            <li>PNG à fond transparent de préférence (sinon JPEG), 2 Mo au maximum.</li>
            <li>Une image très grande est réduite automatiquement.</li>
            <li>Les documents déjà téléchargés ne changent pas ; les suivants portent le nouveau cachet.</li>
          </ul>
          {isSuperAdmin ? (
            <div className="flex flex-wrap gap-2">
              <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              <button
                onClick={() => input.current?.click()}
                disabled={isBusy}
                className="min-h-[44px] px-4 py-2 rounded-lg text-white text-sm font-semibold transition flex items-center gap-2 disabled:opacity-50"
                style={{ background: '#4f46e5' }}
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {stamp?.has_stamp ? 'Remplacer le cachet' : 'Téléverser le cachet'}
              </button>
              {stamp?.has_stamp && (
                <button
                  onClick={onDelete}
                  disabled={isBusy}
                  className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 hover:bg-red-500/10 disabled:opacity-50"
                  style={{ border: '1px solid #334155', color: '#f87171' }}
                >
                  <Trash2 className="w-4 h-4" />
                  Retirer
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs flex items-center gap-1.5" style={{ color: '#94a3b8' }}>
              <FileText className="w-3.5 h-3.5" /> Seul un super-admin peut modifier le cachet.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
