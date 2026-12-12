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
  /** Área molhada de UMA peça (m²); 0 se a peça não tem área molhada marcada */
  areaMolhada: number
  /** Área seca de UMA peça (m²): o que sobra da área líquida sem a molhada */
  areaSeca: number
  /** Itens deixados "a critério do marmorista" */
  criterio: string[]
  /** Acabamento da borda (ex.: "Boleado: só a frente"); vazio se for reto */
  acabamento: string
}

/** Texto do acabamento da borda para a lista, o CSV e o PDF. */
export function textoAcabamento(borda?: number, lados?: string): string {
  if (borda !== 1 && borda !== 2) return ''
  const onde: Record<string, string> = { ftde: 'todas as bordas', f: 'só a frente', fed: 'frente e laterais', ft: 'frente e fundo' }
  return `${borda === 1 ? 'Boleado' : 'Chanfro 45°'}: ${onde[lados ?? 'ftde'] ?? 'todas as bordas'}`
}

export type ListaPecas = {
  itens: ItemPeca[]
  totalPecas: number
  areaTotal: number
  areaMolhadaTotal: number
  areaSecaTotal: number
}

type Contorno = Retangulo | Polilinha

export const ehContorno = (e: Entidade): e is Contorno =>
  e.tipo === 'retangulo' || (e.tipo === 'polilinha' && e.fechada && e.pontos.length >= 3)

/** Área de um contorno fechado em mm². */
export function areaMm2(e: Entidade): number {
  if (e.tipo === 'retangulo') return Math.abs(e.canto2.x - e.canto1.x) * Math.abs(e.canto2.y - e.canto1.y)
  if (e.tipo === 'polilinha') return Math.abs(areaComSinal(e.pontos))
  if (e.tipo === 'circulo') return Math.PI * e.raio * e.raio
  return 0
}

type P = { x: number; y: number }

/** Pontos de um contorno ou círculo (círculo aproximado por 64 lados). */
export function pontosDe(e: Entidade): P[] {
  if (e.tipo === 'retangulo')
    return [e.canto1, { x: e.canto2.x, y: e.canto1.y }, e.canto2, { x: e.canto1.x, y: e.canto2.y }]
  if (e.tipo === 'polilinha') return e.pontos
  if (e.tipo === 'circulo')
    return Array.from({ length: 64 }, (_, i) => ({
      x: e.centro.x + e.raio * Math.cos((i / 64) * 2 * Math.PI),
      y: e.centro.y + e.raio * Math.sin((i / 64) * 2 * Math.PI),
    }))
  return []
}

/** Recorta o polígono pela caixa (Sutherland–Hodgman). */
export function recortarNaCaixa(poly: P[], b: { minX: number; minY: number; maxX: number; maxY: number }): P[] {
  type Lado = { dentro: (p: P) => boolean; cruza: (a: P, c: P) => P }
  const lados: Lado[] = [
    { dentro: (p) => p.x >= b.minX, cruza: (a, c) => ({ x: b.minX, y: a.y + ((c.y - a.y) * (b.minX - a.x)) / (c.x - a.x) }) },
    { dentro: (p) => p.x <= b.maxX, cruza: (a, c) => ({ x: b.maxX, y: a.y + ((c.y - a.y) * (b.maxX - a.x)) / (c.x - a.x) }) },
    { dentro: (p) => p.y >= b.minY, cruza: (a, c) => ({ y: b.minY, x: a.x + ((c.x - a.x) * (b.minY - a.y)) / (c.y - a.y) }) },
    { dentro: (p) => p.y <= b.maxY, cruza: (a, c) => ({ y: b.maxY, x: a.x + ((c.x - a.x) * (b.maxY - a.y)) / (c.y - a.y) }) },
  ]
  let saida = poly
  for (const l of lados) {
    const entrada = saida
    saida = []
    entrada.forEach((atual, i) => {
      const ant = entrada[(i + entrada.length - 1) % entrada.length]
      if (l.dentro(atual)) {
        if (!l.dentro(ant)) saida.push(l.cruza(ant, atual))
        saida.push(atual)
      } else if (l.dentro(ant)) saida.push(l.cruza(ant, atual))
    })
    if (saida.length === 0) return []
  }
  return saida
}

function areaNaCaixa(poly: P[], b: { minX: number; minY: number; maxX: number; maxY: number }): number {
  const r = recortarNaCaixa(poly, b)
  return r.length < 3 ? 0 : Math.abs(areaComSinal(r))
}

/** Área molhada líquida (mm²): contorno ∩ zonas, menos os recortes ∩ zonas. */
function molhadaMm2(contorno: Entidade, recortes: Entidade[], zonas: Entidade[]): number {
  let total = 0
  for (const z of zonas) {
    const caixa = limitesDe(z)
    total += areaNaCaixa(pontosDe(contorno), caixa)
    for (const r of recortes) total -= areaNaCaixa(pontosDe(r), caixa)
  }
  return Math.max(0, total)
}

export const dentro = (e: Entidade, c: Entidade): boolean => {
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
  const grupos = new Map<string, { nome: string; criterio: string[]; acabamento: string; es: Entidade[] }>()
  const soltas: Entidade[] = []
  const zonasSoltas: Entidade[] = []
  for (const e of d.entidades) {
    if (e.tipo === 'cota') continue
    if (e.zona && !e.peca) {
      zonasSoltas.push(e)
      continue
    }
    if (e.peca) {
      const g = grupos.get(e.peca.id) ?? { nome: e.peca.nome, criterio: e.peca.criterio ?? [], acabamento: textoAcabamento(e.peca.tridi?.borda, e.peca.tridi?.bordaLados), es: [] }
      g.es.push(e)
      grupos.set(e.peca.id, g)
    } else soltas.push(e)
  }

  const brutas: { nome: string; contorno: Entidade; recortes: Entidade[]; zonas: Entidade[]; criterio: string[]; acabamento: string }[] = []

  for (const g of grupos.values()) {
    const zonas = g.es.filter((e) => e.zona)
    g.es = g.es.filter((e) => !e.zona) // a área molhada não é contorno nem recorte
    const contornos = g.es.filter(ehContorno)
    if (contornos.length === 0) continue
    const principal = contornos.reduce((a, b) => (areaMm2(b) > areaMm2(a) ? b : a))
    const recortes = g.es.filter((e) => e !== principal && (e.tipo === 'circulo' || ehContorno(e)) && dentro(e, principal))
    brutas.push({ nome: g.nome, contorno: principal, recortes, zonas, criterio: g.criterio, acabamento: g.acabamento })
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
    const zonas = zonasSoltas.filter((z) => {
      const b = limitesDe(z)
      const m = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
      const cb = limitesDe(c)
      return m.x >= cb.minX && m.x <= cb.maxX && m.y >= cb.minY && m.y <= cb.maxY
    })
    brutas.push({ nome: c.tipo === 'retangulo' ? 'Peça avulsa (retângulo)' : 'Peça avulsa (polígono)', contorno: c, recortes, zonas, criterio: [], acabamento: '' })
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
    const molhada = Math.min(mm2, molhadaMm2(b.contorno, b.recortes, b.zonas))
    const areaMolhada = Math.round(molhada) / 1e6
    const areaSeca = Math.max(0, area - areaMolhada)
    const chave = `${b.nome}|${comprimento}|${largura}|${b.recortes.length}|${area.toFixed(4)}|${areaMolhada.toFixed(4)}|${b.criterio.join(',')}|${b.acabamento}`
    const ex = mapa.get(chave)
    if (ex) ex.quantidade++
    else mapa.set(chave, { nome: b.nome, comprimento, largura, quantidade: 1, area, recortes: b.recortes.length, areaMolhada, areaSeca, criterio: b.criterio, acabamento: b.acabamento })
  }

  const itens = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || b.comprimento - a.comprimento)
  return {
    itens,
    totalPecas: itens.reduce((s, i) => s + i.quantidade, 0),
    areaTotal: itens.reduce((s, i) => s + i.area * i.quantidade, 0),
    areaMolhadaTotal: itens.reduce((s, i) => s + i.areaMolhada * i.quantidade, 0),
    areaSecaTotal: itens.reduce((s, i) => s + i.areaSeca * i.quantidade, 0),
  }
}

/** Formata m² no padrão brasileiro (ex.: 1,20). */
export const fmtM2 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
