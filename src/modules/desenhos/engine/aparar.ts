import type { Arco, Entidade, Linha, Ponto } from '../types'
import { distPontoSegmento } from './geometry'
import { varredura, pontoNoAngulo } from './arco'
import { anguloDe, interseccoesPrim, primitivasDe, type Prim } from './interseccao'

const norm = (g: number) => ((g % 360) + 360) % 360
const TOL = 1e-6

export type ResultadoAparar = {
  /** Objetos que saem do desenho (o alvo, ou o alvo desmembrado) */
  remover: string[]
  /** Objetos que entram no lugar */
  novas: Entidade[]
}

/** Retângulo e polilinha viram linhas soltas (uma por lado) para que um trecho possa ser aparado. */
export function explodir(e: Entidade): Linha[] | null {
  if (e.tipo !== 'retangulo' && e.tipo !== 'polilinha') return null
  const prims = primitivasDe(e)
  return prims.map((p) => {
    const s = p as Extract<Prim, { k: 'seg' }>
    return { id: crypto.randomUUID(), tipo: 'linha', inicio: s.a, fim: s.b, ...(e.peca ? { peca: e.peca } : {}) } as Linha
  })
}

const base = (e: Entidade) => {
  const { id: _id, ...resto } = e as Record<string, unknown>
  return resto
}

/** Parâmetros (0..1) dos cruzamentos do segmento a-b com as outras primitivas. */
function cortesNoSegmento(a: Ponto, b: Ponto, cortantes: Prim[]): number[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const ts: number[] = []
  for (const q of cortantes) {
    for (const p of interseccoesPrim({ k: 'seg', a, b }, q)) {
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
      if (t > TOL && t < 1 - TOL) ts.push(t)
    }
  }
  return ts.sort((x, y) => x - y)
}

/** Apara a parte de uma linha em que o clique caiu, entre os cruzamentos mais próximos. */
function aparaLinha(l: Linha, clique: Ponto, cortantes: Prim[]): ResultadoAparar {
  const dx = l.fim.x - l.inicio.x
  const dy = l.fim.y - l.inicio.y
  const len2 = dx * dx + dy * dy
  const ts = cortesNoSegmento(l.inicio, l.fim, cortantes)
  if (ts.length === 0) return { remover: [l.id], novas: [] }
  const tc = Math.max(0, Math.min(1, ((clique.x - l.inicio.x) * dx + (clique.y - l.inicio.y) * dy) / len2))
  const baixo = [...ts].reverse().find((t) => t < tc) ?? 0
  const alto = ts.find((t) => t > tc) ?? 1
  const ponto = (t: number): Ponto => ({ x: l.inicio.x + t * dx, y: l.inicio.y + t * dy })
  const novas: Entidade[] = []
  if (baixo > TOL) novas.push({ ...base(l), id: crypto.randomUUID(), tipo: 'linha', inicio: l.inicio, fim: ponto(baixo) } as Linha)
  if (alto < 1 - TOL) novas.push({ ...base(l), id: crypto.randomUUID(), tipo: 'linha', inicio: ponto(alto), fim: l.fim } as Linha)
  return { remover: [l.id], novas }
}

/** Ângulos (relativos ao início, 0..varredura) dos cruzamentos de um arco/círculo com as outras primitivas. */
function cortesNoArco(c: Ponto, r: number, a0: number | undefined, a1: number | undefined, cortantes: Prim[]): number[] {
  const arc: Prim = { k: 'arc', c, r, ...(a0 !== undefined && a1 !== undefined ? { a0, a1 } : {}) }
  const out: number[] = []
  for (const q of cortantes) for (const p of interseccoesPrim(arc, q)) out.push(anguloDe(c, p))
  return out
}

function aparaArco(e: Arco, clique: Ponto, cortantes: Prim[]): ResultadoAparar {
  const v = varredura(e)
  const rel = (g: number) => norm(g - e.anguloInicio)
  const cortes = cortesNoArco(e.centro, e.raio, e.anguloInicio, e.anguloFim, cortantes)
    .map(rel)
    .filter((s) => s > 1e-4 && s < v - 1e-4)
    .sort((x, y) => x - y)
  if (cortes.length === 0) return { remover: [e.id], novas: [] }
  const sc = Math.min(v, rel(anguloDe(e.centro, clique)))
  const baixo = [...cortes].reverse().find((s) => s < sc) ?? 0
  const alto = cortes.find((s) => s > sc) ?? v
  const novas: Entidade[] = []
  if (baixo > 1e-4) novas.push({ ...base(e), id: crypto.randomUUID(), tipo: 'arco', centro: e.centro, raio: e.raio, anguloInicio: e.anguloInicio, anguloFim: norm(e.anguloInicio + baixo) } as Arco)
  if (alto < v - 1e-4) novas.push({ ...base(e), id: crypto.randomUUID(), tipo: 'arco', centro: e.centro, raio: e.raio, anguloInicio: norm(e.anguloInicio + alto), anguloFim: e.anguloFim } as Arco)
  return { remover: [e.id], novas }
}

function aparaCirculo(e: Extract<Entidade, { tipo: 'circulo' }>, clique: Ponto, cortantes: Prim[]): ResultadoAparar | null {
  const cortes = Array.from(new Set(cortesNoArco(e.centro, e.raio, undefined, undefined, cortantes).map((g) => Math.round(norm(g) * 1e4) / 1e4))).sort((x, y) => x - y)
  if (cortes.length === 0) return { remover: [e.id], novas: [] }
  if (cortes.length < 2) return null // um cruzamento só não separa um trecho
  const gc = norm(anguloDe(e.centro, clique))
  // cruzamento anterior e seguinte ao clique, em volta do círculo
  const anterior = [...cortes].reverse().find((g) => g <= gc) ?? cortes[cortes.length - 1]
  const seguinte = cortes.find((g) => g > gc) ?? cortes[0]
  // o que sobra é o arco que vai do cruzamento seguinte ao anterior
  const novo: Arco = { ...base(e), id: crypto.randomUUID(), tipo: 'arco', centro: e.centro, raio: e.raio, anguloInicio: seguinte, anguloFim: anterior } as Arco
  return { remover: [e.id], novas: [novo] }
}

/**
 * Apara o objeto `alvo` no ponto clicado, usando os demais objetos como "lâminas".
 * Retângulo e polilinha são desmembrados em linhas. Retorna null se não houver o que aparar.
 */
export function aparar(alvo: Entidade, clique: Ponto, outras: Entidade[]): ResultadoAparar | null {
  const cortantes = outras.filter((o) => o.id !== alvo.id).flatMap(primitivasDe)
  if (alvo.tipo === 'linha') return aparaLinha(alvo, clique, cortantes)
  if (alvo.tipo === 'arco') return aparaArco(alvo, clique, cortantes)
  if (alvo.tipo === 'circulo') return aparaCirculo(alvo, clique, cortantes)
  const linhas = explodir(alvo)
  if (!linhas || linhas.length === 0) return null
  // lado clicado
  let idx = 0
  let melhor = Infinity
  linhas.forEach((l, i) => {
    const d = distPontoSegmento(clique, l.inicio, l.fim)
    if (d < melhor) {
      melhor = d
      idx = i
    }
  })
  const r = aparaLinha(linhas[idx], clique, cortantes)
  return { remover: [alvo.id], novas: [...linhas.filter((_, i) => i !== idx), ...r.novas] }
}

export { pontoNoAngulo }
