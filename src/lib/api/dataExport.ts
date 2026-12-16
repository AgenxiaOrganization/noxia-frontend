import { getAuthHeaders } from '../auth'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/api/v1'

/** « Télécharger mes données » : tout l'établissement dans un classeur Excel.
 *  Réservé à l'administrateur, ouvert même si l'abonnement est expiré (core/views.py). */
export async function downloadCompanyData(): Promise<void> {
  const res = await fetch(`${BASE_URL}/data-export/`, { headers: getAuthHeaders() })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail || 'Le téléchargement des données a échoué.')
  }
  const disposition = res.headers.get('Content-Disposition') || ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] || 'NOXIA_Donnees.xlsx'
  const url = window.URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}
