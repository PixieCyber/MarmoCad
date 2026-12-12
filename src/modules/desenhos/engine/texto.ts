import type { Ponto, Texto } from '../types'

/** Largura estimada do texto (Helvetica média ≈ 0,55 × altura por letra). */
export const larguraDoTexto = (t: Pick<Texto, 'texto' | 'altura'>): number => Math.max(1, t.texto.length) * 0.55 * t.altura

/** Os 4 cantos da caixa que envolve o texto (já girada). */
export function cantosDoTexto(t: Texto): Ponto[] {
  const w = larguraDoTexto(t)
  const h = t.altura
  const a = ((t.angulo ?? 0) * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [
    { x: 0, y: -0.2 * h },
    { x: w, y: -0.2 * h },
    { x: w, y: h },
    { x: 0, y: h },
  ].map((p) => ({ x: t.pos.x + p.x * c - p.y * s, y: t.pos.y + p.x * s + p.y * c }))
}
