'use client'

/**
 * « Nox », la mascotte de la visite guidée : un petit personnage rond aux
 * couleurs du thème (variable --theme-primary), qui flotte, cligne des yeux
 * et salue de la main lors de l'accueil et de la fin de la visite.
 */
export function TourMascot({ size = 64, waving = false }: { size?: number; waving?: boolean }) {
  return (
    <div className={`nox-mascot shrink-0${waving ? ' waving' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <style>{`
        .nox-mascot svg { overflow: visible; }
        .nox-mascot .nox-body { animation: nox-float 3.2s ease-in-out infinite; transform-origin: 50% 60%; }
        .nox-mascot .nox-eye { animation: nox-blink 4.5s infinite; transform-box: fill-box; transform-origin: center; }
        .nox-mascot .nox-arm { transform-box: fill-box; transform-origin: 15% 85%; }
        .nox-mascot.waving .nox-arm { animation: nox-wave 1.1s ease-in-out infinite; }
        .nox-mascot .nox-orbit { animation: nox-orbit 6s linear infinite; transform-origin: 50px 14px; }
        @keyframes nox-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        @keyframes nox-blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
        @keyframes nox-wave { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(-22deg); } 75% { transform: rotate(12deg); } }
        @keyframes nox-orbit { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .nox-mascot .nox-body, .nox-mascot .nox-eye, .nox-mascot .nox-arm, .nox-mascot .nox-orbit { animation: none !important; }
        }
      `}</style>
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <defs>
          <linearGradient id="nox-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgb(var(--theme-primary-light, 129 140 248))" />
            <stop offset="100%" stopColor="rgb(var(--theme-primary, 99 102 241))" />
          </linearGradient>
        </defs>
        <g className="nox-body">
          {/* Antenne et son orbite, clin d'œil au logo NOXIA */}
          <line x1="50" y1="26" x2="50" y2="16" stroke="rgb(var(--theme-primary-light, 129 140 248))" strokeWidth="3" strokeLinecap="round" />
          <circle cx="50" cy="14" r="4.5" fill="#34d399" />
          <g className="nox-orbit">
            <ellipse cx="50" cy="14" rx="9" ry="3.5" fill="none" stroke="#34d399" strokeOpacity="0.6" strokeWidth="1.2" />
          </g>
          {/* Bras gauche (fixe) et bras droit (salue) */}
          <path d="M18 62 Q8 66 10 76" stroke="url(#nox-grad)" strokeWidth="7" strokeLinecap="round" fill="none" />
          <g className="nox-arm">
            <path d="M82 60 Q93 52 90 40" stroke="url(#nox-grad)" strokeWidth="7" strokeLinecap="round" fill="none" />
          </g>
          {/* Corps */}
          <rect x="16" y="26" width="68" height="62" rx="30" fill="url(#nox-grad)" />
          {/* Visage */}
          <rect x="25" y="38" width="50" height="32" rx="16" fill="#0f172a" />
          <ellipse className="nox-eye" cx="40" cy="52" rx="4.5" ry="5.5" fill="#e0e7ff" />
          <ellipse className="nox-eye" cx="60" cy="52" rx="4.5" ry="5.5" fill="#e0e7ff" />
          <path d="M43 61 Q50 66 57 61" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          {/* Joues */}
          <circle cx="31" cy="60" r="2.6" fill="#f472b6" fillOpacity="0.55" />
          <circle cx="69" cy="60" r="2.6" fill="#f472b6" fillOpacity="0.55" />
          {/* Lettre N sur le ventre */}
          <text x="50" y="84" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff" fillOpacity="0.9" fontFamily="system-ui, sans-serif">N</text>
        </g>
      </svg>
    </div>
  )
}
