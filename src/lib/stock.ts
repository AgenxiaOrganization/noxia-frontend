/** Un produit a-t-il un stock ? Jamais déduit du signe : une vente faite hors ligne peut
 *  rendre un stock négatif, et « -2 » n'est pas « Illimité ». Seuls les services et les
 *  plats composés n'ont pas de stock. */
export function tracksStock(p: { tracks_stock?: boolean; unit?: string; kind?: string }): boolean {
  return p.tracks_stock ?? (p.unit !== 'service' && p.kind !== 'compose')
}
