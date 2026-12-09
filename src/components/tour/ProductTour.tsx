'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Download, X } from 'lucide-react'
import { getUser } from '@/lib/auth'
import { TourMascot } from './TourMascot'
import { TOUR_STEPS, type TourTarget } from './tourSteps'

/** Événement qui (re)lance la visite depuis n'importe quel composant (menu profil…). */
export const START_TOUR_EVENT = 'noxia:start-tour'
export function startProductTour() {
  window.dispatchEvent(new Event(START_TOUR_EVENT))
}

const GUIDE_PDF_URL = '/guides/guide-utilisation-noxia.pdf'
const SPOT_PADDING = 8
const GAP = 14
const SEARCH_TIMEOUT_MS = 4000

// Mémorisé par utilisateur et par appareil : « done » (terminée), « skipped »
// (passée ou refusée). « Plus tard » ne vaut que pour la session en cours.
const storageKey = (userId: number | string) => `noxia_tour_v1_${userId}`

type Rect = { top: number; left: number; width: number; height: number }

function findTarget(target: TourTarget): HTMLElement | null {
  if (typeof target === 'string') return document.querySelector<HTMLElement>(target)
  const wanted = target.text.toLowerCase()
  const buttons = Array.from(document.querySelectorAll<HTMLElement>('main button, main a'))
  return buttons.find((b) => {
    const label = (b.textContent ?? '').trim().toLowerCase()
    return (target.exact ? label === wanted : label.includes(wanted)) && b.getClientRects().length > 0
  }) ?? null
}

function visibleRect(el: HTMLElement): Rect | null {
  const r = el.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return null
  const vw = window.innerWidth
  const vh = window.innerHeight
  // Hors écran (ex. menu latéral replié sur mobile) : la bulle sera centrée.
  if (r.right <= 0 || r.left >= vw || r.bottom <= 0 || r.top >= vh) return null
  const top = Math.max(r.top, 0)
  const left = Math.max(r.left, 0)
  return { top, left, width: Math.min(r.right, vw) - left, height: Math.min(r.bottom, vh) - top }
}

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5)

/** Place la bulle à côté de la zone éclairée, sans jamais sortir de l'écran. */
function placeCard(rect: Rect | null, card: { width: number; height: number }) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampLeft = (x: number) => Math.min(Math.max(x, 12), vw - card.width - 12)
  const clampTop = (y: number) => Math.min(Math.max(y, 12), vh - card.height - 12)
  if (!rect) return { top: (vh - card.height) / 2, left: (vw - card.width) / 2 }

  const spot = {
    top: rect.top - SPOT_PADDING, left: rect.left - SPOT_PADDING,
    bottom: rect.top + rect.height + SPOT_PADDING, right: rect.left + rect.width + SPOT_PADDING,
  }
  const centeredLeft = clampLeft(rect.left + rect.width / 2 - card.width / 2)
  if (spot.bottom + GAP + card.height <= vh - 12) return { top: spot.bottom + GAP, left: centeredLeft }
  if (spot.top - GAP - card.height >= 12) return { top: spot.top - GAP - card.height, left: centeredLeft }
  const centeredTop = clampTop(rect.top + rect.height / 2 - card.height / 2)
  if (spot.right + GAP + card.width <= vw - 12) return { top: centeredTop, left: spot.right + GAP }
  if (spot.left - GAP - card.width >= 12) return { top: centeredTop, left: spot.left - GAP - card.width }
  // Zone très grande : la bulle se pose en bas à droite, par-dessus.
  return { top: vh - card.height - 16, left: vw - card.width - 16 }
}

export function ProductTour() {
  const router = useRouter()
  const pathname = usePathname()
  const [mode, setMode] = useState<'off' | 'offer' | 'tour'>('off')
  const [index, setIndex] = useState(0)
  const [targetEl, setTargetEl] = useState<HTMLElement | null>(null)
  const [searching, setSearching] = useState(false)
  const [rect, setRect] = useState<Rect | null>(null)
  const [cardSize, setCardSize] = useState({ width: 380, height: 240 })
  const [firstName, setFirstName] = useState('')
  const cardRef = useRef<HTMLDivElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)

  const step = TOUR_STEPS[index]
  const last = TOUR_STEPS.length - 1

  const remember = useCallback((value: 'done' | 'skipped') => {
    const user = getUser()
    if (user) localStorage.setItem(storageKey(user.id), value)
  }, [])

  // Première connexion : Nox propose la visite (une fois par utilisateur et par appareil).
  useEffect(() => {
    const user = getUser()
    if (!user) return
    setFirstName(user.first_name || '')
    const key = storageKey(user.id)
    if (localStorage.getItem(key) || sessionStorage.getItem(`${key}_later`)) return
    const timer = setTimeout(() => setMode('offer'), 1200)
    return () => clearTimeout(timer)
  }, [])

  // Relance manuelle (menu profil).
  useEffect(() => {
    const start = () => { setIndex(0); setMode('tour') }
    window.addEventListener(START_TOUR_EVENT, start)
    return () => window.removeEventListener(START_TOUR_EVENT, start)
  }, [])

  // Pour chaque étape : ouvrir la bonne page, puis attendre que l'élément visé apparaisse.
  useEffect(() => {
    if (mode !== 'tour') return
    setTargetEl(null)
    if (step.route && pathname !== step.route) {
      setSearching(true)
      router.push(step.route)
      return // l'effet repart quand la page a changé
    }
    if (!step.target) { setSearching(false); return }

    setSearching(true)
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const startedAt = Date.now()
    const look = () => {
      if (cancelled) return
      const el = findTarget(step.target!)
      if (el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
      if (el && el.getClientRects().length > 0) {
        setTargetEl(el)
        setSearching(false)
        return
      }
      if (Date.now() - startedAt > SEARCH_TIMEOUT_MS) { setSearching(false); return }
      timer = setTimeout(look, 150)
    }
    look()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [mode, index, pathname, step, router])

  // Suit la position de l'élément (défilement, redimensionnement, contenu qui charge).
  useEffect(() => {
    if (mode !== 'tour' || !targetEl) { setRect(null); return }
    let frame = 0
    let previous: Rect | null = null
    const follow = () => {
      const next = targetEl.isConnected ? visibleRect(targetEl) : null
      if (!sameRect(previous, next)) { previous = next; setRect(next) }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [mode, targetEl])

  // Taille réelle de la bulle, pour la positionner sans débordement.
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const measure = () => setCardSize({ width: el.offsetWidth, height: el.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [mode, index])

  useEffect(() => { primaryRef.current?.focus({ preventScroll: true }) }, [mode, index])

  const close = useCallback((value: 'done' | 'skipped') => {
    remember(value)
    setMode('off')
    setTargetEl(null)
  }, [remember])

  const next = useCallback(() => {
    if (index >= last) close('done')
    else setIndex((i) => i + 1)
  }, [index, last, close])
  const previous = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])

  // Clavier : flèches pour naviguer, Échap pour quitter.
  useEffect(() => {
    if (mode !== 'tour') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); next() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); previous() }
      else if (e.key === 'Escape') { e.preventDefault(); close('skipped') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, next, previous, close])

  if (mode === 'off') return null

  if (mode === 'offer') {
    const later = () => {
      const user = getUser()
      if (user) sessionStorage.setItem(`${storageKey(user.id)}_later`, '1')
      setMode('off')
    }
    return (
      <div className="fixed inset-0 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" style={{ zIndex: 2147483000 }}
        role="dialog" aria-modal="true" aria-labelledby="tour-offer-title">
        <div ref={cardRef} className="w-full max-w-md rounded-2xl border border-dark-800/80 bg-dark-900 p-6 shadow-2xl text-center animate-fade-in">
          <div className="flex justify-center"><TourMascot size={96} waving /></div>
          <h2 id="tour-offer-title" className="mt-3 text-xl font-bold text-white">
            Bienvenue sur NOXIA{firstName ? `, ${firstName}` : ''} !
          </h2>
          <p className="mt-2 text-sm text-dark-300 leading-relaxed">
            Je suis Nox, votre guide. Voulez-vous que je vous fasse visiter l&apos;application ?
            Je vous montre chaque écran et à quoi il sert, en 3 minutes environ.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button ref={primaryRef} onClick={() => { setIndex(1); setMode('tour') }}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-white bg-primary-600 hover:brightness-110 transition">
              Commencer la visite
            </button>
            <div className="flex gap-2">
              <button onClick={later} className="flex-1 py-2 rounded-xl text-sm text-dark-300 border border-dark-800 hover:bg-white/5 hover:text-white transition">
                Plus tard
              </button>
              <button onClick={() => close('skipped')} className="flex-1 py-2 rounded-xl text-sm text-dark-400 hover:bg-white/5 hover:text-white transition">
                Ne plus proposer
              </button>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-dark-500">Relançable à tout moment : menu profil › Visite guidée.</p>
        </div>
      </div>
    )
  }

  const position = placeCard(rect, cardSize)
  const isEdge = index === 0 || index === last
  const progress = ((index + 1) / TOUR_STEPS.length) * 100

  return (
    <div className="fixed inset-0" style={{ zIndex: 2147483000 }} role="dialog" aria-modal="true" aria-labelledby="tour-step-title">
      {/* Voile sombre percé autour de l'élément présenté (ou voile plein si rien à montrer). */}
      {rect ? (
        <div
          className="absolute rounded-xl pointer-events-none"
          style={{
            top: rect.top - SPOT_PADDING, left: rect.left - SPOT_PADDING,
            width: rect.width + SPOT_PADDING * 2, height: rect.height + SPOT_PADDING * 2,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.74), 0 0 0 2px rgb(var(--theme-primary-light)), 0 0 24px 4px rgb(var(--theme-primary) / 0.45)',
            transition: 'top .35s ease, left .35s ease, width .35s ease, height .35s ease',
          }}
        />
      ) : (
        <div className="absolute inset-0" style={{ background: 'rgba(2, 6, 23, 0.74)' }} />
      )}

      <div
        ref={cardRef}
        className="absolute w-[min(380px,calc(100vw-24px))] rounded-2xl border border-dark-800/80 bg-dark-900 shadow-2xl"
        style={{ top: position.top, left: position.left, transition: 'top .35s ease, left .35s ease' }}
      >
        <div className="h-1 rounded-t-2xl bg-dark-800 overflow-hidden">
          <div className="h-full bg-primary-500 transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
        <div className="p-4">
          <div className="flex items-start gap-3">
            <TourMascot size={isEdge ? 72 : 56} waving={isEdge} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary-400">{step.section}</span>
                <button onClick={() => close('skipped')} className="p-1 -m-1 rounded-lg text-dark-400 hover:text-white hover:bg-white/5" aria-label="Quitter la visite" title="Quitter la visite (Échap)">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h2 id="tour-step-title" className="mt-1 text-base font-bold text-white leading-snug">{step.title}</h2>
            </div>
          </div>
          <p className="mt-3 text-sm text-dark-300 leading-relaxed">
            {searching ? 'Un instant, j\'ouvre la bonne page…' : step.body}
          </p>
          {index === last && (
            <a href={GUIDE_PDF_URL} download className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary-400 hover:text-primary-300">
              <Download className="w-4 h-4" /> Télécharger le guide d&apos;utilisation (PDF)
            </a>
          )}
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-xs text-dark-500 tabular-nums">{index + 1} / {TOUR_STEPS.length}</span>
            <div className="flex items-center gap-2">
              {index === 0 ? (
                <button onClick={() => close('skipped')} className="px-3 py-2 rounded-xl text-sm text-dark-400 hover:text-white hover:bg-white/5 transition">
                  Passer
                </button>
              ) : (
                <button onClick={previous} className="px-3 py-2 rounded-xl text-sm text-dark-300 border border-dark-800 hover:bg-white/5 hover:text-white transition flex items-center gap-1">
                  <ArrowLeft className="w-4 h-4" /> Précédent
                </button>
              )}
              <button ref={primaryRef} onClick={next}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-primary-600 hover:brightness-110 transition flex items-center gap-1">
                {index === last ? 'Terminer' : index === 0 ? 'C\'est parti' : 'Suivant'}
                {index !== last && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
