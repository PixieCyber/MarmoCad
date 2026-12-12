import type { Ponto } from '../types'

export function distancia(a: Ponto, b: Ponto): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Ângulo de a para b em graus (0 a 360), com Y para cima. */
export function angulo(a: Ponto, b: Ponto): number {
  const g = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return (g + 360) % 360
}

/** Trava o ponto p no eixo (horizontal ou vertical) mais próximo, a partir de a. */
export function ortogonalizar(a: Ponto, p: Ponto): Ponto {
  return Math.abs(p.x - a.x) >= Math.abs(p.y - a.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y }
}

/** Formata um número em mm: até 1 casa decimal, sem zeros sobrando. */
export function fmt(n: number): string {
  return String(Math.round(n * 10) / 10)
}

export type Caixa = { minX: number; minY: number; maxX: number; maxY: number }

export function caixaDe(a: Ponto, b: Ponto): Caixa {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  }
}

export function pontoNaCaixa(p: Ponto, c: Caixa): boolean {
  return p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY
}

export function distPontoSegmento(p: Ponto, a: Ponto, b: Ponto): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return distancia(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return distancia(p, { x: a.x + t * dx, y: a.y + t * dy })
}

function orientacao(a: Ponto, b: Ponto, c: Ponto): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function segmentosSeCruzam(a: Ponto, b: Ponto, c: Ponto, d: Ponto): boolean {
  return (
    orientacao(a, b, c) * orientacao(a, b, d) < 0 && orientacao(c, d, a) * orientacao(c, d, b) < 0
  )
}

/** O segmento a-b encosta na caixa (ponta dentro ou cruzando uma borda)? */
export function segmentoTocaCaixa(a: Ponto, b: Ponto, c: Caixa): boolean {
  if (pontoNaCaixa(a, c) || pontoNaCaixa(b, c)) return true
  const q1 = { x: c.minX, y: c.minY }
  const q2 = { x: c.maxX, y: c.minY }
  const q3 = { x: c.maxX, y: c.maxY }
  const q4 = { x: c.minX, y: c.maxY }
  return (
    segmentosSeCruzam(a, b, q1, q2) ||
    segmentosSeCruzam(a, b, q2, q3) ||
    segmentosSeCruzam(a, b, q3, q4) ||
    segmentosSeCruzam(a, b, q4, q1)
  )
}
