import { del, get, post } from '../api'

/** Ordinateur équipé de NOXIA Caisse (application Windows, dépôt noxia-desktop). */
export interface PosDevice {
  id: number
  code: string
  name: string
  cash_register: number
  cash_register_name: string
  app_version: string
  last_seen_at: string | null
  revoked_at: string | null
  /** Enregistrements reçus mais pas comptabilisés. */
  problems: number
}

/** Enregistrement d'une caisse que le serveur a gardé sans pouvoir le comptabiliser. */
export interface PosProblem {
  id: number
  seq: number
  type: string
  device: string
  error: string
  occurred_at: string | null
}

// Jamais le cache de 60 s : l'état d'un poste se regarde pendant qu'on le relie.
export const getPosDevices = () => get<PosDevice[]>('/pos/devices/', { skipCache: true })
export const createPairingCode = (cashRegister: number) =>
  post<{ code: string; expires_at: string; cash_register_name: string }>('/pos/devices/', { cash_register: cashRegister })
export const revokePosDevice = (id: number) => del<void>(`/pos/devices/${id}/`)
export const getPosProblems = () => get<PosProblem[]>('/pos/events/quarantine/', { skipCache: true })
export const retryPosProblem = (id: number) => post<{ status: string; error: string }>('/pos/events/quarantine/', { id })
