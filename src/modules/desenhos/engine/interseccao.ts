import type { Entidade, Ponto } from '../types'
import { segmentosDe } from './geometry'
import { varredura } from './arco'

// Geometria de cruzamentos: serve ao snap (interseção, perpendicular, ponto mais próximo),
// ao comando Aparar, ao Arredondar canto e ao Deslocar.

const EPS = 1e-9
const rad = (g: number) => (g * Math.PI) / 180
const graus = (r: number) => (r * 180) / Math.PI
const norm = (g: number) => ((g % 360) + 360) % 360

/** Primitiva geométrica: segmento de reta ou arco (arco sem ângulos = círculo inteiro). */
export type Prim =
  | { k: 'seg'; a: Ponto; b: Ponto }
  | { k: 'arc'; c: Ponto; r: number; a0?: number; a1?: number }

/** Segmentos e arcos que formam o contorno do objeto (cotas e textos não entram). */
export function primitivasDe(e: Entidade): Prim[] {
  switch (e.tipo) {
    case 'linha':
      return [{ k: 'seg', a: e.inicio, b: e.fim }]
    case 'retangulo':
      return segmentosDe(
        [e.canto1, { x: e.canto2.x, y: e.canto1.y }, e.canto2, { x: e.canto1.x, y: e.canto2.y }],
        true,
      ).map(([a, b]) => ({ k: 'seg' as const, a, b }))
    case 'polilinha':
      return segmentosDe(e.pontos, e.fechada).map(([a, b]) => ({ k: 'seg' as const, a, b }))
    case 'circulo':
      return [{ k: 'arc', c: e.centro, r: e.raio }]
    case 'arco':
      return [{ k: 'arc', c: e.centro, r: e.raio, a0: e.anguloInicio, a1: e.anguloFim }]
    default:
      return []
  }
}

/** O ângulo (graus) está dentro do arco da primitiva? */
export function anguloNoArco(p: Extract<Prim, { k: 'arc' }>, g: number): boolean {
  if (p.a0 === undefined || p.a1 === undefined) return true
  const v = varredura({ anguloInicio: p.a0, anguloFim: p.a1 })
  return norm(g - p.a0) <= v + 1e-7
}

export const anguloDe = (c: Ponto, p: Ponto) => norm(graus(Math.atan2(p.y - c.y, p.x - c.x)))

function segSeg(a: Ponto, b: Ponto, c: Ponto, d: Ponto): Ponto[] {
  const r = { x: b.x - a.x, y: b.y - a.y }
  const s = { x: d.x - c.x, y: d.y - c.y }
  const den = r.x * s.y - r.y * s.x
  if (Math.abs(den) < EPS) return []
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den
  const tol = 1e-7
  if (t < -tol || t > 1 + tol || u < -tol || u > 1 + tol) return []
  return [{ x: a.x + t * r.x, y: a.y + t * r.y }]
}

/** Cruzamento do segmento a-b com o círculo de centro c e raio r (só os pontos sobre o segmento). */
function segCirculo(a: Ponto, b: Ponto, c: Ponto, r: number): Ponto[] {
  const d = { x: b.x - a.x, y: b.y - a.y }
  const f = { x: a.x - c.x, y: a.y - c.y }
  const A = d.x * d.x + d.y * d.y
  if (A < EPS) return []
  const B = 2 * (f.x * d.x + f.y * d.y)
  const C = f.x * f.x + f.y * f.y - r * r
  const disc = B * B - 4 * A * C
  if (disc < 0) return []
  const raiz = Math.sqrt(disc)
  const ts = disc < 1e-9 ? [-B / (2 * A)] : [(-B - raiz) / (2 * A), (-B + raiz) / (2 * A)]
  return ts.filter((t) => t >= -1e-7 && t <= 1 + 1e-7).map((t) => ({ x: a.x + t * d.x, y: a.y + t * d.y }))
}

function circCirc(c1: Ponto, r1: number, c2: Ponto, r2: number): Ponto[] {
  const d = Math.hypot(c2.x - c1.x, c2.y - c1.y)
  if (d < EPS || d > r1 + r2 + 1e-7 || d < Math.abs(r1 - r2) - 1e-7) return []
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h2 = r1 * r1 - a * a
  const h = h2 > 0 ? Math.sqrt(h2) : 0
  const mx = c1.x + (a * (c2.x - c1.x)) / d
  const my = c1.y + (a * (c2.y - c1.y)) / d
  const dx = (-(c2.y - c1.y) * h) / d
  const dy = ((c2.x - c1.x) * h) / d
  return h < 1e-7 ? [{ x: mx, y: my }] : [{ x: mx + dx, y: my + dy }, { x: mx - dx, y: my - dy }]
}

/** Pontos em que duas primitivas se cruzam. */
export function interseccoesPrim(p: Prim, q: Prim): Ponto[] {
  let pts: Ponto[]
  if (p.k === 'seg' && q.k === 'seg') return segSeg(p.a, p.b, q.a, q.b)
  if (p.k === 'seg' && q.k === 'arc') pts = segCirculo(p.a, p.b, q.c, q.r).filter((x) => anguloNoArco(q, anguloDe(q.c, x)))
  else if (p.k === 'arc' && q.k === 'seg') pts = segCirculo(q.a, q.b, p.c, p.r).filter((x) => anguloNoArco(p, anguloDe(p.c, x)))
  else if (p.k === 'arc' && q.k === 'arc')
    pts = circCirc(p.c, p.r, q.c, q.r).filter((x) => anguloNoArco(p, anguloDe(p.c, x)) && anguloNoArco(q, anguloDe(q.c, x)))
  else return []
  return pts
}

/** Interseções de dois objetos. */
export function interseccoes(a: Entidade, b: Entidade): Ponto[] {
  const out: Ponto[] = []
  for (const p of primitivasDe(a)) for (const q of primitivasDe(b)) out.push(...interseccoesPrim(p, q))
  return out
}

/** Pé da perpendicular de `ref` sobre a primitiva (pontos candidatos). */
export function pesPerpendiculares(ref: Ponto, p: Prim): Ponto[] {
  if (p.k === 'seg') {
    const dx = p.b.x - p.a.x
    const dy = p.b.y - p.a.y
    const len2 = dx * dx + dy * dy
    if (len2 < EPS) return []
    const t = ((ref.x - p.a.x) * dx + (ref.y - p.a.y) * dy) / len2
    return t >= 0 && t <= 1 ? [{ x: p.a.x + t * dx, y: p.a.y + t * dy }] : []
  }
  const d = Math.hypot(ref.x - p.c.x, ref.y - p.c.y)
  if (d < EPS) return []
  const ux = (ref.x - p.c.x) / d
  const uy = (ref.y - p.c.y) / d
  return [
    { x: p.c.x + ux * p.r, y: p.c.y + uy * p.r },
    { x: p.c.x - ux * p.r, y: p.c.y - uy * p.r },
  ].filter((x) => anguloNoArco(p, anguloDe(p.c, x)))
}

/** Ponto da primitiva mais próximo de `ref`. */
export function pontoMaisProximo(ref: Ponto, p: Prim): Ponto | null {
  if (p.k === 'seg') {
    const dx = p.b.x - p.a.x
    const dy = p.b.y - p.a.y
    const len2 = dx * dx + dy * dy
    if (len2 < EPS) return p.a
    const t = Math.max(0, Math.min(1, ((ref.x - p.a.x) * dx + (ref.y - p.a.y) * dy) / len2))
    return { x: p.a.x + t * dx, y: p.a.y + t * dy }
  }
  const d = Math.hypot(ref.x - p.c.x, ref.y - p.c.y)
  const g = d < EPS ? 0 : anguloDe(p.c, ref)
  if (anguloNoArco(p, g)) return { x: p.c.x + Math.cos(rad(g)) * p.r, y: p.c.y + Math.sin(rad(g)) * p.r }
  // fora da faixa do arco: a ponta mais perto
  if (p.a0 === undefined || p.a1 === undefined) return null
  const e0 = { x: p.c.x + Math.cos(rad(p.a0)) * p.r, y: p.c.y + Math.sin(rad(p.a0)) * p.r }
  const e1 = { x: p.c.x + Math.cos(rad(p.a1)) * p.r, y: p.c.y + Math.sin(rad(p.a1)) * p.r }
  return Math.hypot(ref.x - e0.x, ref.y - e0.y) <= Math.hypot(ref.x - e1.x, ref.y - e1.y) ? e0 : e1
}
