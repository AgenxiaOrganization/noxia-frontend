'use client'

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

interface NumberInputProps extends NativeProps {
  value: number | string | null | undefined
  /** Recoit le nombre saisi, ou `fallback` tant que la case est vide. */
  onValueChange: (value: number) => void
  /** Valeur retenue pour une case vide (et affichee en quittant la case). */
  fallback?: number
  /** Nombre entier uniquement (quantites, unites par casier…). */
  integer?: boolean
}

function toText(value: number | string | null | undefined) {
  return value === null || value === undefined ? '' : String(value)
}

/**
 * Champ numerique qui se laisse vider pendant la saisie. Un `<input type="number">`
 * relie a `parseInt(...) || 1` remettait 1 des que la case etait videe : sur
 * mobile, taper « 24 » donnait « 124 ». Ici, le texte saisi reste tel quel,
 * le parent recoit `fallback` tant que la case est vide, les zeros en tete
 * disparaissent (« 0600 » -> « 600 ») et le contenu est selectionne quand on
 * touche la case, pour que la frappe le remplace.
 */
export function NumberInput({ value, onValueChange, fallback = 0, integer = false, onFocus, onBlur, ...rest }: NumberInputProps) {
  const [text, setText] = useState(toText(value))
  const focused = useRef(false)

  // Valeur changee de l'exterieur (ouverture d'un autre produit…) : on suit, sauf pendant la saisie.
  useEffect(() => {
    if (!focused.current) setText(toText(value))
  }, [value])

  const parse = (raw: string) => (integer ? parseInt(raw, 10) : parseFloat(raw))

  return (
    <input
      {...rest}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      step={rest.step ?? (integer ? 1 : 'any')}
      value={text}
      onFocus={(e) => {
        focused.current = true
        e.currentTarget.select()
        onFocus?.(e)
      }}
      onChange={(e) => {
        let raw = e.target.value
        if (/^0+\d/.test(raw)) raw = raw.replace(/^0+(?=\d)/, '')
        setText(raw)
        const n = parse(raw)
        onValueChange(raw === '' || Number.isNaN(n) ? fallback : n)
      }}
      onBlur={(e) => {
        focused.current = false
        const n = parse(text)
        setText(toText(text === '' || Number.isNaN(n) ? fallback : n))
        onBlur?.(e)
      }}
    />
  )
}
