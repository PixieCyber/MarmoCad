import type { Desenho, Entidade, Retangulo, Polilinha } from '../types'
import { areaComSinal } from '../engine/geometry'
import { limitesDe } from '../engine/selecao'

export type ItemPeca = {
  nome: string
  /** Maior medida da peça (mm), tomada na caixa que envolve o contorno */
  comprimento: number
  largura: number
  quantidade: number
  /** Área de UMA peça, já sem os recortes (m²) */
  area: number
  recortes: number
}

export type ListaPecas = {
  itens: ItemPeca[]
  totalPecas: number
  areaTotal: number
}

type Contorno = Retangulo | Polilinha

const ehContorno = (e: Entidade): e is Contorno =>
  e.tipo === 'retangulo' || (e.tipo === 'polilinha' && e.fechada && e.pontos.length >= 3)

/** Área de um contorno fechado em mm². */
function areaMm2(e: Entidade): number {
  if (e.tipo === 'retangulo') return Math.abs(e.canto2.x - e.canto1.x) * Math.abs(e.canto2.y - e.canto1.y)
  if (e.tipo === 'polilinha') return Math.abs(areaComSinal(e.pontos))
  if (e.tipo === 'circulo') return Math.PI * e.raio * e.raio
  return 0
}

const dentro = (e: Entidade, c: Entidade): boolean => {
  const a = limitesDe(e)
  const b = limitesDe(c)
  const t = 0.01
  return a.minX >= b.minX - t && a.maxX <= b.maxX + t && a.minY >= b.minY - t && a.maxY <= b.maxY + t
}

/**
 * Lista de peças para o plano de corte.
 * - Cada peça do catálogo (grupo) vira uma peça: o contorno é o maior retângulo/polígono do grupo,
 *   e círculos/retângulos dentro dele são recortes (descontados da área).
 * - Retângulos e polígonos fechados soltos viram "Peça avulsa" (os que estão dentro de outro contorno solto são recortes).
 * - Peças iguais (mesmo nome e medidas) são agrupadas, somando a quantidade.
 */
export function listaDePecas(d: Desenho): ListaPecas {
  const grupos = new Map<string, { nome: string; es: Entidade[] }>()
  const soltas: Entidade[] = []
  for (const e of d.entidades) {
    if (e.tipo === 'cota') continue
    if (e.peca) {
      const g = grupos.get(e.peca.id) ?? { nome: e.peca.nome, es: [] }
      g.es.push(e)
      grupos.set(e.peca.id, g)
    } else soltas.push(e)
  }

  const brutas: { nome: string; contorno: Entidade; recortes: Entidade[] }[] = []

  for (const g of grupos.values()) {
    const contornos = g.es.filter(ehContorno)
    if (contornos.length === 0) continue
    const principal = contornos.reduce((a, b) => (areaMm2(b) > areaMm2(a) ? b : a))
    const recortes = g.es.filter((e) => e !== principal && (e.tipo === 'circulo' || ehContorno(e)) && dentro(e, principal))
    brutas.push({ nome: g.nome, contorno: principal, recortes })
  }

  const fechadasSoltas = soltas.filter((e) => ehContorno(e))
  const ehRecorteSolto = new Set<Entidade>()
  for (const c of soltas.filter((e) => e.tipo === 'circulo' || ehContorno(e))) {
    const pai = fechadasSoltas.find((o) => o !== c && areaMm2(o) > areaMm2(c) && dentro(c, o))
    if (pai) ehRecorteSolto.add(c)
  }
  for (const c of fechadasSoltas) {
    if (ehRecorteSolto.has(c)) continue
    const recortes = soltas.filter(
      (o) => o !== c && ehRecorteSolto.has(o) && dentro(o, c) && areaMm2(o) < areaMm2(c),
    )
    brutas.push({ nome: c.tipo === 'retangulo' ? 'Peça avulsa (retângulo)' : 'Peça avulsa (polígono)', contorno: c, recortes })
  }

  const mapa = new Map<string, ItemPeca>()
  for (const b of brutas) {
    const l = limitesDe(b.contorno)
    const w = l.maxX - l.minX
    const h = l.maxY - l.minY
    const comprimento = Math.round(Math.max(w, h))
    const largura = Math.round(Math.min(w, h))
    const mm2 = Math.max(0, areaMm2(b.contorno) - b.recortes.reduce((s, r) => s + areaMm2(r), 0))
    const area = Math.round(mm2) / 1e6
    const chave = `${b.nome}|${comprimento}|${largura}|${b.recortes.length}|${area.toFixed(4)}`
    const ex = mapa.get(chave)
    if (ex) ex.quantidade++
    else mapa.set(chave, { nome: b.nome, comprimento, largura, quantidade: 1, area, recortes: b.recortes.length })
  }

  const itens = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || b.comprimento - a.comprimento)
  return {
    itens,
    totalPecas: itens.reduce((s, i) => s + i.quantidade, 0),
    areaTotal: itens.reduce((s, i) => s + i.area * i.quantidade, 0),
  }
}

/** Formata m² no padrão brasileiro (ex.: 1,20). */
export const fmtM2 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
