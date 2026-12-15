'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Download, Loader2, MonitorSmartphone, PlugZap, RotateCw, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { DESKTOP_APP_URL, DESKTOP_APP_VERSION } from '@/components/landing/links'
import type { CashRegister } from '@/lib/api/sales'
import {
  createPairingCode, getPosDevices, getPosProblems, retryPosProblem, revokePosDevice, type PosDevice, type PosProblem,
} from '@/lib/api/pos'
import { isFeatureNotIncludedError } from '@/components/ui/FeatureLockedScreen'

const PROBLEM_LABELS: Record<string, string> = {
  sale: 'Vente', sale_cancel: 'Annulation', sale_modify: 'Modification', session_open: 'Ouverture de caisse', session_close: 'Clôture de caisse',
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'jamais'

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback

/** Ordinateurs équipés de NOXIA Caisse : les relier à une caisse, les suivre, les déconnecter. */
export default function PosDevices({ cashRegisters }: { cashRegisters: CashRegister[] }) {
  const [devices, setDevices] = useState<PosDevice[] | null>(null)
  const [problems, setProblems] = useState<PosProblem[]>([])
  const [registerId, setRegisterId] = useState<number | ''>('')
  const [pairing, setPairing] = useState<{ code: string; expires_at: string; cash_register_name: string } | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [locked, setLocked] = useState(false)

  const load = useCallback(async () => {
    try {
      const list = await getPosDevices()
      setDevices(list)
      setProblems(list.some(d => d.problems > 0) ? await getPosProblems() : [])
    } catch (err) {
      if (isFeatureNotIncludedError(err)) setLocked(true)
      else setDevices(prev => prev ?? [])
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Pendant l'appairage, la liste se met à jour toute seule : le poste apparaît dès que le code est saisi.
  useEffect(() => {
    if (!pairing) return
    const timer = setInterval(() => {
      load()
      if (new Date(pairing.expires_at).getTime() < Date.now()) setPairing(null)
    }, 5000)
    return () => clearInterval(timer)
  }, [pairing, load])

  if (locked) return null

  const active = (devices ?? []).filter(d => !d.revoked_at)
  const chosen = registerId || cashRegisters.find(r => r.is_active)?.id || ''
  const replaced = active.find(d => d.cash_register === chosen)

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true)
    try { await action(); await load() } catch (err) { toast.error(messageOf(err, fallback)) } finally { setBusy(false) }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 sm:p-4 backdrop-blur-md space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
        <h3 className="font-semibold text-white text-sm sm:text-base flex items-center gap-2"><MonitorSmartphone className="w-4 h-4 text-indigo-400" /> Ordinateurs de caisse</h3>
        <p className="text-xs text-slate-400 mt-0.5">NOXIA Caisse, l&apos;application Windows, vend même sans internet. Un ordinateur par caisse.</p>
        <p className="text-xs text-slate-400 mt-1">Windows peut afficher un avertissement à l&apos;installation : « Informations complémentaires », puis « Exécuter quand même ».</p>
        </div>
        <a href={DESKTOP_APP_URL} download className="shrink-0 px-3 py-2 rounded-lg text-sm text-white border border-slate-700 hover:border-indigo-500 flex items-center justify-center gap-1.5 transition">
          <Download className="w-4 h-4" /> Télécharger la version {DESKTOP_APP_VERSION}
        </a>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end gap-2">
        <label className="flex-1 space-y-1">
          <span className="text-xs text-slate-400">Caisse à équiper</span>
          <select
            value={chosen}
            onChange={e => { setRegisterId(Number(e.target.value)); setPairing(null) }}
            className="w-full rounded-lg px-3 py-2 text-sm text-white bg-slate-800 border border-slate-700 outline-none focus:border-indigo-500"
          >
            {cashRegisters.filter(r => r.is_active).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <button
          onClick={() => chosen && run(async () => setPairing(await createPairingCode(chosen)), 'Impossible de créer le code.')}
          disabled={busy || !chosen}
          className="px-3 py-2 rounded-lg text-sm bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlugZap className="w-4 h-4" />} Connecter un ordinateur
        </button>
      </div>
      {replaced && !pairing && (
        <p className="text-xs text-amber-300">« {replaced.name || replaced.code} » encaisse déjà sur cette caisse. Un autre ordinateur le remplacera.</p>
      )}

      {pairing && (
        <div role="status" className="rounded-xl border border-indigo-500/50 bg-indigo-950/40 p-4 text-center">
          <p className="text-sm text-slate-300">Saisissez ce code dans NOXIA Caisse, sur l&apos;ordinateur de « {pairing.cash_register_name} » :</p>
          <p className="my-2 text-3xl font-bold tracking-[.2em] text-white">{pairing.code}</p>
          <p className="text-xs text-slate-400">Valable une seule fois, jusqu&apos;à {new Date(pairing.expires_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.</p>
        </div>
      )}

      {devices === null ? <Loader2 className="w-5 h-5 animate-spin text-slate-400" /> : active.length === 0 ? (
        <p className="text-sm text-slate-400">Aucun ordinateur connecté.</p>
      ) : (
        <ul className="space-y-2">
          {active.map(d => (
            <li key={d.id} className="p-3 rounded-xl border border-slate-800 bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-white text-sm">{d.cash_register_name} <span className="text-slate-400 font-normal">• {d.code}{d.name && ` • ${d.name}`}</span></p>
                <p className="text-xs text-slate-400">Dernier contact : {when(d.last_seen_at)}{d.app_version && ` • version ${d.app_version}`}</p>
              </div>
              {confirming === d.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-amber-300">Il ne pourra plus vendre.</span>
                  <button onClick={() => run(async () => { await revokePosDevice(d.id); setConfirming(null) }, 'Déconnexion impossible.')} disabled={busy}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white">Déconnecter</button>
                  <button onClick={() => setConfirming(null)} className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700">Garder</button>
                </div>
              ) : (
                <button onClick={() => setConfirming(d.id)} className="px-3 py-1.5 rounded-lg text-xs text-slate-300 border border-slate-700 hover:border-rose-500 hover:text-rose-400 flex items-center gap-1.5 transition">
                  <Unplug className="w-3.5 h-3.5" /> Déconnecter
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {problems.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-amber-300 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> À traiter ({problems.length})</h4>
          <p className="text-xs text-slate-400">Reçus mais pas comptabilisés. Corrigez la cause si vous le pouvez, puis réessayez. Sinon, contactez le support.</p>
          {problems.map(p => (
            <div key={p.id} className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-white">{PROBLEM_LABELS[p.type] ?? p.type} n°{p.seq} • {p.device} • {when(p.occurred_at)}</p>
                <p className="text-xs text-slate-300 break-words">{p.error}</p>
              </div>
              <button
                onClick={() => run(async () => {
                  const result = await retryPosProblem(p.id)
                  if (result.status === 'resolved') toast.success('Enregistrement comptabilisé.')
                  else toast.error(result.error || 'Toujours impossible à comptabiliser.')
                }, 'Nouvel essai impossible.')}
                disabled={busy}
                className="px-3 py-1.5 rounded-lg text-xs text-white border border-slate-700 hover:border-indigo-500 flex items-center gap-1.5"
              ><RotateCw className="w-3.5 h-3.5" /> Réessayer</button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
