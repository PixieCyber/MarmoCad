import type { Entidade, Ponto } from '../types'
import { passosDaGrade } from './grade'
import { pontoNoAngulo, varredura } from './arco'
import { interseccoes, pesPerpendiculares, pontoMaisProximo, primitivasDe } from './interseccao'
import { limitesDe } from './selecao'
import type { Viewport } from './viewport'

export type TipoSnap = 'extremo' | 'meio' | 'centro' | 'quadrante' | 'interseccao' | 'perpendicular' | 'proximo' | 'grade'
export type ResultadoSnap = { ponto: Ponto; tipo: TipoSnap | null }

/** Distância (em px) em que o ponteiro "gruda" nos pontos */
const RAIO_PX = 12

type PontoSnap = { ponto: Ponto; tipo: TipoSnap }

const meio = (a: Ponto, b: Ponto): Ponto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function pontosDeSnap(entidades: Entidade[]): PontoSnap[] {
  const out: PontoSnap[] = []
  for (const e of entidades) {
    switch (e.tipo) {
      case 'linha':
        out.push({ ponto: e.inicio, tipo: 'extremo' }, { ponto: e.fim, tipo: 'extremo' })
        out.push({ ponto: meio(e.inicio, e.fim), tipo: 'meio' })
        break
      case 'retangulo': {
        const a = e.canto1
        const b = { x: e.canto2.x, y: e.canto1.y }
        const c = e.canto2
        const d = { x: e.canto1.x, y: e.canto2.y }
        for (const p of [a, b, c, d]) out.push({ ponto: p, tipo: 'extremo' })
        for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) out.push({ ponto: meio(p, q), tipo: 'meio' })
        out.push({ ponto: meio(a, c), tipo: 'centro' })
        break
      }
      case 'circulo': {
        const { centro: o, raio: r } = e
        out.push({ ponto: o, tipo: 'centro' })
        out.push({ ponto: { x: o.x + r, y: o.y }, tipo: 'quadrante' })
        out.push({ ponto: { x: o.x - r, y: o.y }, tipo: 'quadrante' })
        out.push({ ponto: { x: o.x, y: o.y + r }, tipo: 'quadrante' })
        out.push({ ponto: { x: o.x, y: o.y - r }, tipo: 'quadrante' })
        break
      }
      case 'polilinha': {
        e.pontos.forEach((p, i) => {
          out.push({ ponto: p, tipo: 'extremo' })
          const prox = e.pontos[i + 1] ?? (e.fechada ? e.pontos[0] : undefined)
          if (prox) out.push({ ponto: meio(p, prox), tipo: 'meio' })
        })
        break
      }
      case 'arco':
        out.push({ ponto: e.centro, tipo: 'centro' })
        out.push({ ponto: pontoNoAngulo(e, e.anguloInicio), tipo: 'extremo' })
        out.push({ ponto: pontoNoAngulo(e, e.anguloFim), tipo: 'extremo' })
        out.push({ ponto: pontoNoAngulo(e, e.anguloInicio + varredura(e) / 2), tipo: 'meio' })
        break
      case 'cota':
      case 'texto':
        break // cotas e textos não servem de referência para o snap
    }
  }
  return out
}

/** Objetos cuja caixa (com folga) contém o ponto: só esses entram nas contas mais pesadas do snap. */
function proximos(raw: Ponto, entidades: Entidade[], folga: number): Entidade[] {
  return entidades.filter((e) => {
    if (e.tipo === 'cota' || e.tipo === 'texto') return false
    const l = limitesDe(e)
    return raw.x >= l.minX - folga && raw.x <= l.maxX + folga && raw.y >= l.minY - folga && raw.y <= l.maxY + folga
  })
}

/**
 * Procura o ponto "imantado" mais próximo do mouse:
 * 1º pontos dos objetos (extremos, meios, centros), 2º interseção entre objetos, 3º perpendicular
 * (a partir de `ref`, o último ponto fixado), 4º ponto mais próximo sobre um objeto, 5º grade.
 * `extras` são pontos soltos (ex.: vértices da polilinha em andamento).
 * Com o snap desligado, devolve o ponto livre (arredondado a 0,1 mm).
 */
export function calcularSnap(
  raw: Ponto,
  entidades: Entidade[],
  v: Viewport,
  ativo: boolean,
  extras: Ponto[] = [],
  ref: Ponto | null = null,
): ResultadoSnap {
  if (!ativo) {
    return { ponto: { x: Math.round(raw.x * 10) / 10, y: Math.round(raw.y * 10) / 10 }, tipo: null }
  }
  const raioMm = RAIO_PX / v.zoom
  let melhor: PontoSnap | null = null
  let menor = raioMm
  const candidatos = [...pontosDeSnap(entidades), ...extras.map((p): PontoSnap => ({ ponto: p, tipo: 'extremo' }))]
  for (const ps of candidatos) {
    const d = Math.hypot(ps.ponto.x - raw.x, ps.ponto.y - raw.y)
    if (d <= menor) {
      menor = d
      melhor = ps
    }
  }
  if (melhor) return { ponto: melhor.ponto, tipo: melhor.tipo }

  const perto = proximos(raw, entidades, raioMm)
  // interseção entre dois objetos
  if (perto.length >= 2) {
    let ponto: Ponto | null = null
    let d0 = raioMm
    for (let i = 0; i < perto.length; i++)
      for (let j = i + 1; j < perto.length; j++)
        for (const p of interseccoes(perto[i], perto[j])) {
          const d = Math.hypot(p.x - raw.x, p.y - raw.y)
          if (d <= d0) {
            d0 = d
            ponto = p
          }
        }
    if (ponto) return { ponto, tipo: 'interseccao' }
  }
  // perpendicular ao último ponto
  if (ref) {
    let ponto: Ponto | null = null
    let d0 = raioMm
    for (const e of perto)
      for (const pr of primitivasDe(e))
        for (const p of pesPerpendiculares(ref, pr)) {
          const d = Math.hypot(p.x - raw.x, p.y - raw.y)
          if (d <= d0) {
            d0 = d
            ponto = p
          }
        }
    if (ponto) return { ponto, tipo: 'perpendicular' }
  }
  // ponto mais próximo sobre o objeto (só bem encostado, para não atrapalhar a grade)
  {
    let ponto: Ponto | null = null
    let d0 = raioMm / 2
    for (const e of perto)
      for (const pr of primitivasDe(e)) {
        const p = pontoMaisProximo(raw, pr)
        if (!p) continue
        const d = Math.hypot(p.x - raw.x, p.y - raw.y)
        if (d <= d0) {
          d0 = d
          ponto = p
        }
      }
    if (ponto) return { ponto, tipo: 'proximo' }
  }

  const passo = passosDaGrade(v.zoom).menor
  return {
    ponto: { x: Math.round(raw.x / passo) * passo, y: Math.round(raw.y / passo) * passo },
    tipo: 'grade',
  }
}
