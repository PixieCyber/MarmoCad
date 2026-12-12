import type { Desenho, Entidade, Ponto } from '../types'
import { geometriaCota, valorCota } from '../engine/cotas'
import { pontosAproximados } from '../engine/arco'
import { fmt } from '../engine/geometry'
import { fmtM2, listaDePecas } from './pecas'

export const FOLHAS = { A4: { w: 297, h: 210 }, A3: { w: 420, h: 297 } } as const
export type TamanhoFolha = keyof typeof FOLHAS
export const ESCALAS_EXPORTAR = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 500]

/** Primitivas já em milímetros de papel, com Y para BAIXO (como o papel e o SVG). */
export type Prim =
  | { t: 'linha'; a: Ponto; b: Ponto; w: number; cor: string }
  | { t: 'poli'; pts: Ponto[]; fechada: boolean; w: number; cor: string; preencher?: string }
  | { t: 'circ'; c: Ponto; r: number; w: number; cor: string }
  | { t: 'texto'; p: Ponto; txt: string; h: number; align: 'left' | 'center' | 'right'; angulo?: number; cor: string; negrito?: boolean }

const COR_PECA = '#111111'
const COR_ZONA = '#2563eb'
const COR_ZONA_FUNDO = '#cfe0fc'
const COR_COTA = '#0f766e'
const COR_LEGENDA = '#111111'
const COR_ROTULO = '#6b7280'

const MARGEM = 10
const ALTURA_LEGENDA = 30
const RESPIRO = 8

export type Folha = {
  w: number
  h: number
  prims: Prim[]
  /** O desenho cabe na área útil na escala pedida? */
  cabe: boolean
  /** Menor escala (maior desenho) da lista padrão em que ele cabe */
  escalaSugerida: number | null
  vazio: boolean
}

/** Primitivas do desenho em coordenadas do MUNDO (mm reais, Y para cima) — anotações já em tamanho de papel × escala. */
function primitivasMundo(entidades: Entidade[], escala: number): Prim[] {
  const k = escala // texto 3,5 mm no papel
  const lw = 0.35 * escala
  const lwc = 0.15 * escala
  const out: Prim[] = []
  // A área molhada vai primeiro, para o contorno da peça ficar por cima do preenchimento
  const ordenadas = [...entidades.filter((e) => e.zona), ...entidades.filter((e) => !e.zona)]
  for (const e of ordenadas) {
    if (e.zona && (e.tipo === 'retangulo' || (e.tipo === 'polilinha' && e.fechada))) {
      const pts =
        e.tipo === 'retangulo'
          ? [e.canto1, { x: e.canto2.x, y: e.canto1.y }, e.canto2, { x: e.canto1.x, y: e.canto2.y }]
          : e.pontos
      out.push({ t: 'poli', pts, fechada: true, w: 0, cor: COR_ZONA_FUNDO, preencher: COR_ZONA_FUNDO })
      out.push({ t: 'poli', pts, fechada: true, w: lwc, cor: COR_ZONA })
      continue
    }
    switch (e.tipo) {
      case 'linha':
        out.push({ t: 'linha', a: e.inicio, b: e.fim, w: lw, cor: COR_PECA })
        break
      case 'retangulo': {
        const { canto1: a, canto2: b } = e
        out.push({ t: 'poli', pts: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], fechada: true, w: lw, cor: COR_PECA })
        break
      }
      case 'circulo':
        out.push({ t: 'circ', c: e.centro, r: e.raio, w: lw, cor: COR_PECA })
        break
      case 'polilinha':
        out.push({ t: 'poli', pts: e.pontos, fechada: e.fechada, w: lw, cor: COR_PECA })
        break
      case 'arco':
        out.push({ t: 'poli', pts: pontosAproximados(e, 64), fechada: false, w: lw, cor: COR_PECA })
        break
      case 'cota': {
        const g = geometriaCota(e, k)
        out.push({ t: 'linha', a: g.ext1[0], b: g.ext1[1], w: lwc, cor: COR_COTA })
        out.push({ t: 'linha', a: g.ext2[0], b: g.ext2[1], w: lwc, cor: COR_COTA })
        out.push({ t: 'linha', a: g.linha[0], b: g.linha[1], w: lwc, cor: COR_COTA })
        out.push({ t: 'poli', pts: g.seta1, fechada: true, w: 0, cor: COR_COTA, preencher: COR_COTA })
        out.push({ t: 'poli', pts: g.seta2, fechada: true, w: 0, cor: COR_COTA, preencher: COR_COTA })
        // texto sempre "de pé"
        let a = g.texto.angulo
        while (a > 90) a -= 180
        while (a <= -90) a += 180
        const r = (a * Math.PI) / 180
        const cima = { x: -Math.sin(r), y: Math.cos(r) }
        const d = 0.6 * k
        out.push({
          t: 'texto',
          p: { x: g.texto.centro.x + cima.x * d, y: g.texto.centro.y + cima.y * d },
          txt: fmt(valorCota(e)),
          h: g.texto.altura,
          align: 'center',
          angulo: a,
          cor: COR_COTA,
        })
        break
      }
      case 'texto':
        if (e.texto.trim()) out.push({ t: 'texto', p: e.pos, txt: e.texto, h: e.altura, align: 'left', angulo: e.angulo ?? 0, cor: COR_PECA })
        break
    }
  }
  return out
}

function pontosDe(p: Prim): Ponto[] {
  switch (p.t) {
    case 'linha':
      return [p.a, p.b]
    case 'poli':
      return p.pts
    case 'circ':
      return [
        { x: p.c.x - p.r, y: p.c.y - p.r },
        { x: p.c.x + p.r, y: p.c.y + p.r },
      ]
    case 'texto': {
      // estimativa da caixa do texto (largura média de 0,55 da altura por caractere)
      const w = p.txt.length * p.h * 0.55
      const r = ((p.angulo ?? 0) * Math.PI) / 180
      const f = p.align === 'left' ? 0 : p.align === 'right' ? 1 : 0.5
      const ax = Math.cos(r) * w
      const ay = Math.sin(r) * w
      return [
        { x: p.p.x - ax * f, y: p.p.y - ay * f },
        { x: p.p.x + ax * (1 - f), y: p.p.y + ay * (1 - f) },
      ]
    }
  }
}

/** Corta o texto para caber em `largura` mm (Helvetica média ≈ 0,52 × altura por caractere). */
export function caber(txt: string, altura: number, largura: number): string {
  const max = Math.max(1, Math.floor(largura / (altura * 0.52)))
  return txt.length <= max ? txt : txt.slice(0, Math.max(0, max - 3)) + '...'
}

function legenda(d: Desenho, w: number, h: number, tamanho: TamanhoFolha): Prim[] {
  const x0 = MARGEM
  const x1 = w - MARGEM
  const y1 = h - MARGEM
  const y0 = y1 - ALTURA_LEGENDA
  const larg = x1 - x0
  const out: Prim[] = []
  const linha = (a: Ponto, b: Ponto, lw = 0.25) => out.push({ t: 'linha', a, b, w: lw, cor: COR_LEGENDA })
  linha({ x: x0, y: y0 }, { x: x1, y: y0 }, 0.5)
  const meio = (y0 + y1) / 2
  linha({ x: x0, y: meio }, { x: x1, y: meio })

  // Avisos logo acima da legenda: área molhada e itens a critério do marmorista
  const temZona = d.entidades.some((e) => e.zona)
  const criterios = [...new Set(d.entidades.flatMap((e) => e.peca?.criterio ?? []))]
  const avisos: string[] = []
  if (temZona) avisos.push('Área molhada em azul; as demais áreas são secas.')
  if (criterios.length) avisos.push(`A critério do marmorista: ${criterios.join('; ')}.`)
  avisos.forEach((a, i) =>
    out.push({
      t: 'texto',
      p: { x: x0 + 2, y: y0 - 1.5 - (avisos.length - 1 - i) * 3.6 },
      txt: caber(a, 2.8, larg - 4),
      h: 2.8,
      align: 'left',
      cor: temZona && i === 0 ? COR_ZONA : COR_LEGENDA,
    }),
  )

  const lista = listaDePecas(d)
  const hoje = new Date().toLocaleDateString('pt-BR')
  const linhas: [string, string][][] = [
    [
      ['MARMORARIA', d.marmoraria || '-'],
      ['PROJETO', d.nome || '-'],
      ['CLIENTE', d.cliente || '-'],
      ['PEDIDO Nº', d.pedido || '-'],
    ],
    [
      ['MATERIAL', d.material || '-'],
      ['OBSERVAÇÕES', d.observacoes.replace(/\s+/g, ' ') || '-'],
      ['PEÇAS / ÁREA', lista.totalPecas ? `${lista.totalPecas} pç / ${fmtM2(lista.areaTotal)} m²` : '-'],
      ['ESCALA / DATA', `1:${d.escala} - ${tamanho} - ${hoje}`],
    ],
  ]
  const fr = [0.3, 0.3, 0.22, 0.18]
  const altL = (y1 - y0) / 2
  linhas.forEach((cels, i) => {
    let x = x0
    cels.forEach(([rot, val], j) => {
      const cw = larg * fr[j]
      const yTopo = y0 + i * altL
      if (j > 0) linha({ x, y: yTopo }, { x, y: yTopo + altL })
      out.push({ t: 'texto', p: { x: x + 2, y: yTopo + 4 }, txt: rot, h: 2.2, align: 'left', cor: COR_ROTULO })
      const tam = i === 0 && j === 0 ? 5 : 3.8
      out.push({
        t: 'texto',
        p: { x: x + 2, y: yTopo + altL - 3.2 },
        txt: caber(val, tam, cw - 4),
        h: tam,
        align: 'left',
        cor: COR_LEGENDA,
        negrito: i === 0 && j === 0,
      })
      x += cw
    })
  })
  return out
}

/** Monta a folha pronta para desenhar (PDF, PNG ou pré-visualização). */
export function montarFolha(d: Desenho, tamanho: TamanhoFolha): Folha {
  const { w, h } = FOLHAS[tamanho]
  const mundo = primitivasMundo(d.entidades, d.escala)
  const vazio = mundo.length === 0

  const areaX0 = MARGEM + RESPIRO
  const areaY0 = MARGEM + RESPIRO
  const areaW = w - 2 * (MARGEM + RESPIRO)
  const areaH = h - 2 * MARGEM - ALTURA_LEGENDA - 2 * RESPIRO

  const prims: Prim[] = [
    { t: 'poli', pts: [{ x: MARGEM, y: MARGEM }, { x: w - MARGEM, y: MARGEM }, { x: w - MARGEM, y: h - MARGEM }, { x: MARGEM, y: h - MARGEM }], fechada: true, w: 0.7, cor: COR_LEGENDA },
  ]

  let cabe = true
  let escalaSugerida: number | null = null

  if (!vazio) {
    const pts = mundo.flatMap(pontosDe)
    const minX = Math.min(...pts.map((p) => p.x))
    const maxX = Math.max(...pts.map((p) => p.x))
    const minY = Math.min(...pts.map((p) => p.y))
    const maxY = Math.max(...pts.map((p) => p.y))
    const e = d.escala
    const larg = (maxX - minX) / e
    const alt = (maxY - minY) / e
    cabe = larg <= areaW && alt <= areaH

    // menor escala padrão em que o desenho (com anotações) cabe
    for (const n of ESCALAS_EXPORTAR) {
      const m = primitivasMundo(d.entidades, n).flatMap(pontosDe)
      const lw = (Math.max(...m.map((p) => p.x)) - Math.min(...m.map((p) => p.x))) / n
      const lh = (Math.max(...m.map((p) => p.y)) - Math.min(...m.map((p) => p.y))) / n
      if (lw <= areaW && lh <= areaH) {
        escalaSugerida = n
        break
      }
    }

    // mundo (mm, Y para cima) → papel (mm, Y para baixo), centralizado na área útil
    const ox = areaX0 + (areaW - larg) / 2
    const oy = areaY0 + (areaH - alt) / 2
    const P = (p: Ponto): Ponto => ({ x: ox + (p.x - minX) / e, y: oy + (maxY - p.y) / e })
    for (const p of mundo) {
      switch (p.t) {
        case 'linha':
          prims.push({ ...p, a: P(p.a), b: P(p.b), w: p.w / e })
          break
        case 'poli':
          prims.push({ ...p, pts: p.pts.map(P), w: p.w / e })
          break
        case 'circ':
          prims.push({ ...p, c: P(p.c), r: p.r / e, w: p.w / e })
          break
        case 'texto':
          prims.push({ ...p, p: P(p.p), h: p.h / e })
          break
      }
    }
  }

  prims.push(...legenda(d, w, h, tamanho))
  return { w, h, prims, cabe, escalaSugerida, vazio }
}
