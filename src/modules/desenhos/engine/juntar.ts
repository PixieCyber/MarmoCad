import type { Entidade, Polilinha, Ponto } from '../types'
import { pontoNoAngulo, varredura } from './arco'

/** Resultado de "Juntar": o que foi criado, o que foi consumido e o que ficou aberto. */
export type ResultadoJuntar = {
  novas: Polilinha[]
  consumidas: string[]
  fechadas: number
  abertas: number
}

type Elem = { id: string; pts: Ponto[]; origem: Entidade }

const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y)

function elemDe(e: Entidade): Elem | null {
  if (e.tipo === 'linha') return dist(e.inicio, e.fim) < 1e-6 ? null : { id: e.id, pts: [e.inicio, e.fim], origem: e }
  if (e.tipo === 'arco') {
    const v = varredura(e)
    const n = Math.max(2, Math.ceil(v / 4))
    return { id: e.id, pts: Array.from({ length: n + 1 }, (_, i) => pontoNoAngulo(e, e.anguloInicio + (v * i) / n)), origem: e }
  }
  if (e.tipo === 'polilinha' && !e.fechada && e.pontos.length >= 2) return { id: e.id, pts: e.pontos, origem: e }
  return null
}

/**
 * Junta linhas, arcos e polilinhas abertas que se encostam pelas pontas (até `tol` mm de folga).
 * Sequências que voltam ao início viram polilinha FECHADA (vira peça na lista e no 3D); as demais
 * viram uma polilinha aberta. Linhas soltas, sem vizinhas, ficam como estão.
 */
export function juntar(entidades: Entidade[], tol = 0.5): ResultadoJuntar {
  const els = entidades.map(elemDe).filter((x): x is Elem => x !== null)
  const vazio: ResultadoJuntar = { novas: [], consumidas: [], fechadas: 0, abertas: 0 }
  if (els.length < 2 && !(els.length === 1 && dist(els[0].pts[0], els[0].pts[els[0].pts.length - 1]) <= tol)) return vazio

  // Agrupa as pontas que estão no mesmo lugar em "nós"
  type Ponta = { el: number; fim: boolean }
  const nos: { p: Ponto; pontas: Ponta[] }[] = []
  const noDe = (el: number, fim: boolean): number => {
    const p = fim ? els[el].pts[els[el].pts.length - 1] : els[el].pts[0]
    let i = nos.findIndex((n) => dist(n.p, p) <= tol)
    if (i < 0) {
      nos.push({ p, pontas: [] })
      i = nos.length - 1
    }
    nos[i].pontas.push({ el, fim })
    return i
  }
  const noIni = els.map((_, i) => noDe(i, false))
  const noFim = els.map((_, i) => noDe(i, true))

  const usado = new Array<boolean>(els.length).fill(false)
  const r: ResultadoJuntar = { novas: [], consumidas: [], fechadas: 0, abertas: 0 }

  /** Próximo elemento ligado ao nó (só se o nó tem exatamente duas pontas). */
  const vizinho = (no: number, el: number, fim: boolean): Ponta | null => {
    const ps = nos[no].pontas
    if (ps.length !== 2) return null
    const o = ps.find((q) => !(q.el === el && q.fim === fim))
    return o ?? null
  }

  for (let s = 0; s < els.length; s++) {
    if (usado[s]) continue
    // cadeia como lista de [elemento, invertido?]
    const cadeia: { el: number; inv: boolean }[] = [{ el: s, inv: false }]
    usado[s] = true
    let fechou = false
    // para frente
    for (;;) {
      const ult = cadeia[cadeia.length - 1]
      const no = ult.inv ? noIni[ult.el] : noFim[ult.el]
      const v = vizinho(no, ult.el, !ult.inv)
      if (!v) break
      if (v.el === cadeia[0].el && cadeia.length >= 1) {
        // volta ao início: fecha se chega pela ponta inicial do primeiro
        const prim = cadeia[0]
        if (v.fim === prim.inv) fechou = true
        break
      }
      if (usado[v.el]) break
      usado[v.el] = true
      cadeia.push({ el: v.el, inv: v.fim })
    }
    // para trás
    if (!fechou) {
      for (;;) {
        const prim = cadeia[0]
        const no = prim.inv ? noFim[prim.el] : noIni[prim.el]
        const v = vizinho(no, prim.el, prim.inv)
        if (!v || usado[v.el]) break
        usado[v.el] = true
        cadeia.unshift({ el: v.el, inv: !v.fim })
      }
    }
    // Elemento sozinho que já fecha em si (polilinha aberta cujas pontas se encostam)
    const so = cadeia.length === 1
    if (so && !fechou) {
      const e = els[cadeia[0].el]
      if (dist(e.pts[0], e.pts[e.pts.length - 1]) <= tol && e.pts.length >= 4) fechou = true
      else {
        // linha ou arco isolado: não há o que juntar
        usado[cadeia[0].el] = true
        continue
      }
    }
    // pontos da cadeia
    const pts: Ponto[] = []
    for (const c of cadeia) {
      const p = c.inv ? [...els[c.el].pts].reverse() : els[c.el].pts
      pts.push(...(pts.length ? p.slice(1) : p))
    }
    if (fechou && pts.length > 1 && dist(pts[0], pts[pts.length - 1]) <= tol) pts.pop()
    const base = els[cadeia[0].el].origem
    const com3d = cadeia.map((c) => els[c.el].origem).find((o) => o.altura3d !== undefined || o.elev3d !== undefined)
    const nova: Polilinha = {
      id: crypto.randomUUID(),
      tipo: 'polilinha',
      pontos: pts,
      fechada: fechou && pts.length >= 3,
      ...(base.peca ? { peca: base.peca } : {}),
      ...(com3d?.altura3d !== undefined ? { altura3d: com3d.altura3d } : {}),
      ...(com3d?.elev3d !== undefined ? { elev3d: com3d.elev3d } : {}),
    }
    if (fechou && pts.length < 3) continue
    r.novas.push(nova)
    r.consumidas.push(...cadeia.map((c) => els[c.el].id))
    if (nova.fechada) r.fechadas++
    else r.abertas++
  }
  return r
}
