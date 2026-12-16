'use client'

import { useState } from 'react'
import { Database, Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { downloadCompanyData } from '@/lib/api/dataExport'

const CONTENTS = [
  'Ventes, une ligne par vente (numéro, date, paiement, montant, qui a encaissé)',
  'Articles vendus, avec formules et accompagnements',
  'Corrections et annulations, avec le motif et leur auteur',
  'Produits et prix, stock actuel et mouvements de stock',
  'Fournisseurs et commandes',
  'Dépenses, paie et employés',
  'Sessions de la caisse Windows',
]

/** Paramètres > Mes données : tout l'établissement dans un classeur Excel (administrateur). */
export default function DataExportCard() {
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async () => {
    setIsExporting(true)
    try {
      await downloadCompanyData()
      toast.success('Vos données ont été téléchargées.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Le téléchargement des données a échoué.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="rounded-xl p-5 sm:p-6" style={{ background: 'rgba(30, 41, 59, 0.5)', border: '1px solid #334155' }}>
      <h3 className="font-semibold text-sm text-white mb-2 flex items-center gap-2">
        <Database className="w-4 h-4 text-primary-400" />
        Télécharger toutes les données de l&apos;établissement
      </h3>
      <p className="text-sm mb-4" style={{ color: '#94a3b8' }}>
        Un fichier Excel, une feuille par sujet, lisible sans NOXIA. Vos données vous appartiennent :
        ce téléchargement reste possible même si l&apos;abonnement a expiré.
      </p>
      <ul className="text-xs space-y-1 mb-5 list-disc pl-5" style={{ color: '#94a3b8' }}>
        {CONTENTS.map(line => <li key={line}>{line}</li>)}
      </ul>
      <button
        onClick={handleExport}
        disabled={isExporting}
        className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white transition flex items-center gap-2 disabled:opacity-50"
        style={{ background: '#4f46e5' }}
      >
        {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        Télécharger mes données (Excel)
      </button>
    </div>
  )
}
