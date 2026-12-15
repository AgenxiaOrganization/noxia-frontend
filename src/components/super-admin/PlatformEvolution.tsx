'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { TrendingUp } from 'lucide-react'
import type { HistoryMonth } from '@/lib/controleApi'

/** Une mesure = un petit graphique : des échelles différentes (inscriptions,
 * FCFA) ne partagent jamais un même axe. */
const MEASURES: { key: keyof Omit<HistoryMonth, 'month'>; title: string; hint: string; money?: boolean }[] = [
  { key: 'signups', title: 'Inscriptions', hint: 'Nouveaux établissements créés' },
  { key: 'active_companies', title: 'Établissements actifs', hint: 'Avec au moins une vente payée dans le mois' },
  { key: 'subscription_payments', title: 'Abonnements payés', hint: 'Paiements MyPVit confirmés' },
  { key: 'subscription_revenue', title: 'Revenus abonnements', hint: 'Payés à NOXIA par les établissements', money: true },
  { key: 'orders', title: 'Ventes des établissements', hint: 'Nombre de ventes payées' },
  { key: 'sales_revenue', title: 'CA des établissements', hint: 'Total de leurs ventes payées', money: true },
]

const BAR = '#818cf8'
const GRID = '#334155'
const AXIS = '#64748b'

function monthLabel(month: string, long = false) {
  const [year, m] = month.split('-').map(Number)
  return new Date(year, m - 1, 1).toLocaleDateString('fr-FR', long ? { month: 'long', year: 'numeric' } : { month: 'short' })
}

function formatValue(value: number, money?: boolean) {
  return money ? `${value.toLocaleString('fr-FR')} FCFA` : value.toLocaleString('fr-FR')
}

function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`
  if (value >= 1_000) return `${(value / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`
  return value.toLocaleString('fr-FR')
}

function ChartTooltip({ active, payload, money }: { active?: boolean; payload?: { payload: HistoryMonth; value: number }[]; money?: boolean }) {
  if (!active || !payload?.length) return null
  const row = payload[0]
  return (
    <div className="rounded-lg px-3 py-2 text-xs shadow-lg" style={{ background: '#0f172a', border: '1px solid #334155' }}>
      <p style={{ color: '#94a3b8' }}>{monthLabel(row.payload.month, true)}</p>
      <p className="font-semibold text-white">{formatValue(row.value, money)}</p>
    </div>
  )
}

function MeasureChart({ history, measure }: { history: HistoryMonth[]; measure: (typeof MEASURES)[number] }) {
  const current = history[history.length - 1]?.[measure.key] ?? 0
  const previous = history[history.length - 2]?.[measure.key] ?? 0
  const total = history.reduce((sum, row) => sum + row[measure.key], 0)
  const diff = current - previous
  return (
    <div className="p-4 rounded-xl border" style={{ background: '#1e293b', borderColor: '#334155' }}>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-sm font-semibold text-white">{measure.title}</h4>
        <p className="text-lg font-bold text-white leading-tight shrink-0">{formatValue(current, measure.money)}</p>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <p style={{ color: '#64748b' }}>{measure.hint}</p>
        <p style={{ color: '#94a3b8' }}>
          ce mois · {diff === 0 ? 'stable' : `${diff > 0 ? '+' : '−'}${formatValue(Math.abs(diff), measure.money)}`} vs mois dernier
        </p>
      </div>
      <div className="h-36 mt-3" role="img" aria-label={`${measure.title} par mois, 12 derniers mois`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={history} margin={{ top: 4, right: 0, bottom: 0, left: -12 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={GRID} strokeOpacity={0.5} />
            <XAxis dataKey="month" tickFormatter={(m: string) => monthLabel(m)} tick={{ fill: AXIS, fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tickFormatter={compact} tick={{ fill: AXIS, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
            <Tooltip cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} content={<ChartTooltip money={measure.money} />} />
            <Bar dataKey={measure.key} fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs mt-2" style={{ color: '#64748b' }}>12 mois : {formatValue(total, measure.money)}</p>
    </div>
  )
}

export default function PlatformEvolution({ history }: { history: HistoryMonth[] }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <TrendingUp className="w-4 h-4" style={{ color: '#818cf8' }} />
        <h3 className="font-semibold text-white">Évolution de la plateforme (12 derniers mois)</h3>
      </div>
      {history.length === 0 ? (
        <div className="p-6 rounded-xl border text-center text-sm" style={{ background: '#1e293b', borderColor: '#334155', color: '#64748b' }}>
          L’historique apparaîtra au prochain envoi des serveurs (toutes les 10 minutes) après leur mise à jour.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {MEASURES.map((measure) => <MeasureChart key={measure.key} history={history} measure={measure} />)}
        </div>
      )}
    </section>
  )
}
