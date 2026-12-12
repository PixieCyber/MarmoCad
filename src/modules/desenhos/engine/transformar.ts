import type { Entidade, GrupoPeca, Ponto, Polilinha } from '../types'
import { pontosDeSnap } from './snap'
import { transladar } from './selecao'

/** Uma transformação rígida do plano: mover, girar ou espelhar. */
export type Transf = {
  pt: (p: Ponto) => Ponto
  /** Giro em graus (anti-horário); 0 se não gira */
  giro: number
  /** Espelhamento: ângulo do eixo em graus (0 = eixo horizontal, 90 = vertical) */
  eixo?: number
}

const rad = (g: number) => (g * Math.PI) / 180
const norm = (g: number) => ((g % 360) + 360) % 360

export const tMover = (dx: number, dy: number): Transf => ({ pt: (p) => ({ x: p.x + dx, y: p.y + dy }), giro: 0 })

export function tGirar(c: Ponto, graus: number): Transf {
  const co = Math.cos(rad(graus))
  const si = Math.sin(rad(graus))
  return {
    giro: graus,
    pt: (p) => ({ x: c.x + (p.x - c.x) * co - (p.y - c.y) * si, y: c.y + (p.x - c.x) * si + (p.y - c.y) * co }),
  }
}

export function tEspelhar(a: Ponto, b: Ponto): Transf | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-9) return null
  return {
    giro: 0,
    eixo: norm((Math.atan2(dy, dx) * 180) / Math.PI),
    pt: (p) => {
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
      const fx = a.x + t * dx
      const fy = a.y + t * dy
      return { x: 2 * fx - p.x, y: 2 * fy - p.y }
    },
  }
}

const multiplo90 = (g: number) => Math.abs(((g % 90) + 90) % 90) < 1e-6 || Math.abs((((g % 90) + 90) % 90) - 90) < 1e-6

/** O retângulo continua com lados nos eixos depois da transformação? */
const mantemRetangulo = (t: Transf) => (t.eixo === undefined ? multiplo90(t.giro) : multiplo90(t.eixo))

/** Troca as letras dos lados (f frente, t fundo, e esquerda, d direita) conforme a transformação. */
export function mapaDeLados(t: Transf): Record<string, string> {
  const id = { f: 'f', t: 't', e: 'e', d: 'd' }
  if (t.eixo !== undefined) {
    if (Math.abs(t.eixo - 90) < 1e-6 || Math.abs(t.eixo - 270) < 1e-6) return { ...id, e: 'd', d: 'e' }
    if (t.eixo < 1e-6 || Math.abs(t.eixo - 180) < 1e-6 || Math.abs(t.eixo - 360) < 1e-6) return { ...id, f: 't', t: 'f' }
    return id
  }
  if (!multiplo90(t.giro)) return id
  const n = Math.round(norm(t.giro) / 90) % 4
  if (n === 1) return { f: 'd', d: 't', t: 'e', e: 'f' }
  if (n === 2) return { f: 't', t: 'f', e: 'd', d: 'e' }
  if (n === 3) return { f: 'e', e: 't', t: 'd', d: 'f' }
  return id
}

/** Dados do grupo da peça depois da transformação (os lados da saia e da borda acompanham). */
export function transformarPeca(g: GrupoPeca, t: Transf): GrupoPeca {
  const td = g.tridi
  if (!td) return g
  const m = mapaDeLados(t)
  const troca = (s: string) => s.split('').map((c) => m[c] ?? c).join('')
  return {
    ...g,
    tridi: {
      ...td,
      ...(td.saia ? { saia: { ...td.saia, lados: troca(td.saia.lados) } } : {}),
      ...(td.bordaLados ? { bordaLados: troca(td.bordaLados) } : {}),
    },
  }
}

/** Aplica a transformação a um objeto. O retângulo vira polilinha se sair dos eixos. */
export function transformarEntidade(e: Entidade, t: Transf): Entidade {
  switch (e.tipo) {
    case 'linha':
      return { ...e, inicio: t.pt(e.inicio), fim: t.pt(e.fim) }
    case 'retangulo': {
      if (mantemRetangulo(t)) return { ...e, canto1: t.pt(e.canto1), canto2: t.pt(e.canto2) }
      const pts = [e.canto1, { x: e.canto2.x, y: e.canto1.y }, e.canto2, { x: e.canto1.x, y: e.canto2.y }].map(t.pt)
      const p: Polilinha = { ...e, tipo: 'polilinha', pontos: pts, fechada: true }
      delete (p as Record<string, unknown>).canto1
      delete (p as Record<string, unknown>).canto2
      return p
    }
    case 'circulo':
      return { ...e, centro: t.pt(e.centro) }
    case 'polilinha':
      return { ...e, pontos: e.pontos.map(t.pt) }
    case 'arco': {
      const centro = t.pt(e.centro)
      if (t.eixo !== undefined) {
        return { ...e, centro, anguloInicio: norm(2 * t.eixo - e.anguloFim), anguloFim: norm(2 * t.eixo - e.anguloInicio) }
      }
      return { ...e, centro, anguloInicio: norm(e.anguloInicio + t.giro), anguloFim: norm(e.anguloFim + t.giro) }
    }
    case 'cota': {
      const out = { ...e, p1: t.pt(e.p1), p2: t.pt(e.p2) }
      return t.eixo !== undefined ? { ...out, offset: -e.offset } : out
    }
    case 'texto':
      return { ...e, pos: t.pt(e.pos), angulo: norm((e.angulo ?? 0) + t.giro) || undefined }
  }
}

const IGUAL = 0.01

/**
 * Cotas que estão "coladas" nos objetos que foram transformados (as pontas da cota coincidem com pontos
 * do objeto) acompanham o movimento. Cotas selecionadas já foram transformadas junto, então ficam de fora.
 */
export function acompanharCotas(lista: Entidade[], antes: Entidade[], t: Transf, ignorar: Set<string>): Entidade[] {
  const pontos = antes.filter((e) => e.tipo !== 'cota').flatMap((e) => pontosDeSnap([e]).map((q) => q.ponto))
  if (pontos.length === 0) return lista
  const colado = (p: Ponto) => pontos.some((q) => Math.abs(q.x - p.x) < IGUAL && Math.abs(q.y - p.y) < IGUAL)
  return lista.map((e) => {
    if (e.tipo !== 'cota' || ignorar.has(e.id)) return e
    const a = colado(e.p1)
    const b = colado(e.p2)
    if (!a && !b) return e
    const novo = { ...e, p1: a ? t.pt(e.p1) : e.p1, p2: b ? t.pt(e.p2) : e.p2 }
    return a && b && t.eixo !== undefined ? { ...novo, offset: -e.offset } : novo
  })
}

/** Move cotas coladas num objeto que foi editado (ex.: mudou de tamanho): casa os pontos antigos e novos. */
export function acompanharEdicao(lista: Entidade[], antes: Entidade, depois: Entidade): Entidade[] {
  if (antes.tipo === 'cota' || antes.tipo !== depois.tipo) return lista
  const a = pontosDeSnap([antes])
  const d = pontosDeSnap([depois])
  if (a.length !== d.length) return lista
  const pares = a.map((q, i) => [q.ponto, d[i].ponto] as const).filter(([p, q]) => Math.abs(p.x - q.x) > IGUAL || Math.abs(p.y - q.y) > IGUAL)
  if (pares.length === 0) return lista
  const acha = (p: Ponto) => pares.find(([q]) => Math.abs(q.x - p.x) < IGUAL && Math.abs(q.y - p.y) < IGUAL)?.[1]
  return lista.map((e) => {
    if (e.tipo !== 'cota' || e.id === depois.id) return e
    const n1 = acha(e.p1)
    const n2 = acha(e.p2)
    return n1 || n2 ? { ...e, p1: n1 ?? e.p1, p2: n2 ?? e.p2 } : e
  })
}

export { transladar }
