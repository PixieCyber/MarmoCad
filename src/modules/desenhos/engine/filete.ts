import type { Arco, Entidade, Linha, Polilinha, Ponto } from '../types'
import { anguloDe } from './interseccao'

const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y)
const unit = (a: Ponto, b: Ponto): Ponto => {
  const d = dist(a, b) || 1
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }
}
const norm = (g: number) => ((g % 360) + 360) % 360

/** Canto arredondado entre dois lados que saem de X na direção u1 e u2. */
type Canto = { t1: Ponto; t2: Ponto; centro: Ponto; raio: number; tamanho: number; ang1: number; ang2: number } | null

function cantoArredondado(X: Ponto, u1: Ponto, u2: Ponto, r: number): Canto {
  const cos = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y))
  const theta = Math.acos(cos)
  if (theta < 1e-3 || Math.PI - theta < 1e-3) return null
  const t = r / Math.tan(theta / 2)
  const b = { x: u1.x + u2.x, y: u1.y + u2.y }
  const bl = Math.hypot(b.x, b.y)
  const bis = { x: b.x / bl, y: b.y / bl }
  const dc = r / Math.sin(theta / 2)
  const centro = { x: X.x + bis.x * dc, y: X.y + bis.y * dc }
  const t1 = { x: X.x + u1.x * t, y: X.y + u1.y * t }
  const t2 = { x: X.x + u2.x * t, y: X.y + u2.y * t }
  const a1 = anguloDe(centro, t1)
  const a2 = anguloDe(centro, t2)
  return { t1, t2, centro, raio: r, tamanho: t, ang1: a1, ang2: a2 }
}

/** Arco de t1 a t2 pelo caminho curto. */
function arcoCurto(c: NonNullable<Canto>): { inicio: number; fim: number } {
  return norm(c.ang2 - c.ang1) <= 180 ? { inicio: c.ang1, fim: c.ang2 } : { inicio: c.ang2, fim: c.ang1 }
}

/**
 * Arredonda o canto entre duas linhas (raio r; r = 0 só encontra as duas no canto). `c1` e `c2` são os pontos
 * clicados: indicam o lado de cada linha que fica.
 */
export function arredondarLinhas(l1: Linha, c1: Ponto, l2: Linha, c2: Ponto, r: number): { linhas: [Linha, Linha]; arco?: Arco } | null {
  const d1 = unit(l1.inicio, l1.fim)
  const d2 = unit(l2.inicio, l2.fim)
  const den = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(den) < 1e-9) return null
  const t = ((l2.inicio.x - l1.inicio.x) * d2.y - (l2.inicio.y - l1.inicio.y) * d2.x) / den
  const X = { x: l1.inicio.x + d1.x * t, y: l1.inicio.y + d1.y * t }
  const lado = (l: Linha, d: Ponto, c: Ponto): { u: Ponto; longe: Ponto } => {
    const s = (c.x - X.x) * d.x + (c.y - X.y) * d.y >= 0 ? 1 : -1
    const u = { x: d.x * s, y: d.y * s }
    // ponta da linha que fica desse lado do canto
    const pa = (l.inicio.x - X.x) * u.x + (l.inicio.y - X.y) * u.y
    const pb = (l.fim.x - X.x) * u.x + (l.fim.y - X.y) * u.y
    return { u, longe: pa >= pb ? l.inicio : l.fim }
  }
  const a = lado(l1, d1, c1)
  const b = lado(l2, d2, c2)
  const ate = (ponto: Ponto) => (ponto.x - X.x) * a.u.x + (ponto.y - X.y) * a.u.y
  if (ate(a.longe) <= 1e-6 || (b.longe.x - X.x) * b.u.x + (b.longe.y - X.y) * b.u.y <= 1e-6) return null
  const refaz = (l: Linha, longe: Ponto, fim: Ponto): Linha => {
    const { id, ...resto } = l
    return { ...resto, id, inicio: longe, fim }
  }
  if (r < 1e-6) return { linhas: [refaz(l1, a.longe, X), refaz(l2, b.longe, X)] }
  const canto = cantoArredondado(X, a.u, b.u, r)
  if (!canto) return null
  if (canto.tamanho > dist(a.longe, X) + 1e-6 || canto.tamanho > dist(b.longe, X) + 1e-6) return null
  const ar = arcoCurto(canto)
  const arco: Arco = { id: crypto.randomUUID(), tipo: 'arco', centro: canto.centro, raio: r, anguloInicio: ar.inicio, anguloFim: ar.fim }
  return { linhas: [refaz(l1, a.longe, canto.t1), refaz(l2, b.longe, canto.t2)], arco }
}

/** Vértices de um retângulo ou polígono, para arredondar cantos. */
function verticesDe(e: Entidade): Ponto[] | null {
  if (e.tipo === 'retangulo') {
    const x1 = Math.min(e.canto1.x, e.canto2.x)
    const x2 = Math.max(e.canto1.x, e.canto2.x)
    const y1 = Math.min(e.canto1.y, e.canto2.y)
    const y2 = Math.max(e.canto1.y, e.canto2.y)
    return [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }]
  }
  if (e.tipo === 'polilinha' && e.fechada && e.pontos.length >= 3) return e.pontos
  return null
}

/**
 * Arredonda o vértice mais perto de `clique` num retângulo ou polígono fechado. O arco vira vários
 * pequenos lados (a cada ~4°), então o retângulo passa a ser uma polilinha fechada.
 */
export function arredondarVertice(e: Entidade, clique: Ponto, r: number, tolMm: number): Polilinha | null {
  const v = verticesDe(e)
  if (!v || r < 1e-6) return null
  let i = 0
  let melhor = Infinity
  v.forEach((p, k) => {
    const d = dist(p, clique)
    if (d < melhor) {
      melhor = d
      i = k
    }
  })
  if (melhor > tolMm) return null
  const n = v.length
  const X = v[i]
  const ant = v[(i - 1 + n) % n]
  const prox = v[(i + 1) % n]
  const u1 = unit(X, ant)
  const u2 = unit(X, prox)
  const canto = cantoArredondado(X, u1, u2, r)
  if (!canto) return null
  if (canto.tamanho > dist(X, ant) + 1e-6 || canto.tamanho > dist(X, prox) + 1e-6) return null
  const ar = arcoCurto(canto)
  let varre = norm(ar.fim - ar.inicio)
  if (varre === 0) varre = 360
  // o arco vai de t1 a t2: se o curto está invertido, percorre ao contrário
  const horario = ar.inicio !== canto.ang1
  const passos = Math.max(2, Math.ceil(varre / 4))
  const arc: Ponto[] = []
  for (let k = 0; k <= passos; k++) {
    const g = horario ? ar.fim - (varre * k) / passos : ar.inicio + (varre * k) / passos
    const rg = (g * Math.PI) / 180
    arc.push({ x: canto.centro.x + r * Math.cos(rg), y: canto.centro.y + r * Math.sin(rg) })
  }
  arc[0] = canto.t1
  arc[arc.length - 1] = canto.t2
  const pts: Ponto[] = []
  v.forEach((p, k) => (k === i ? pts.push(...arc) : pts.push(p)))
  const { id, peca, zona, altura3d, elev3d } = e
  return { id, tipo: 'polilinha', pontos: pts, fechada: true, ...(peca ? { peca } : {}), ...(zona ? { zona } : {}), ...(altura3d !== undefined ? { altura3d } : {}), ...(elev3d !== undefined ? { elev3d } : {}) }
}
