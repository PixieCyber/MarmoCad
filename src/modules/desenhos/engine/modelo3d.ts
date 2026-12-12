import type { Desenho, Entidade } from '../types'
import { areaMm2, dentro, ehContorno, pontosDe, recortarNaCaixa } from '../exportar/pecas'
import { limitesDe } from './selecao'
import { pontosAproximados } from './arco'

type P = { x: number; y: number }

/** Uma tira de saia: caixa na planta (mm) pendurada sob a pedra. */
export type Saia = { x0: number; y0: number; x1: number; y1: number; altura: number }

/** Uma peça em 3D: tampo (contorno com furos), saias e área molhada. Planta em mm, Y para cima. */
export type Placa3D = {
  nome: string
  contorno: P[]
  /** Todos os recortes (cuba, ralo, torneira) */
  furos: P[][]
  /** Recortes que são cubas (bacia com profundidade): subconjunto de `furos` */
  cubas: { contorno: P[]; prof: number }[]
  borda: 0 | 1 | 2
  /** Lados com acabamento (f, t, e, d); com os quatro, vale para todas as bordas do contorno */
  bordaLados: string
  /** Friso da pingadeira na face de baixo: y (planta) do meio do friso */
  pingadeiraY?: number
  /** Bacia desenhada por linhas: de apoio (sobe acima da pedra) ou esculpida (desce na pedra) */
  bacia?: { tipo: 'apoio' | 'esculpida' | 'semi'; prof: number; boca: P[]; fundo: P[] | null; redonda: boolean }
  espessura: number
  /** Elevação da base (mm); 0 para as peças do catálogo */
  z0?: number
  saias: Saia[]
  /** Áreas molhadas já recortadas pelo contorno (com os furos que caem dentro delas) */
  molhadas: { contorno: P[]; furos: P[][] }[]
}

/** Caixa de pedra (nicho): x e y da planta, z para cima, em mm. */
export type Caixa3D = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; parede?: boolean }

/** Desenho livre aberto: linha (altura 0) ou parede (altura > 0), a partir da elevação z0. */
export type Traco3D = { pts: P[]; fechado: boolean; z0: number; altura: number }

export type Modelo3D = { placas: Placa3D[]; caixas: Caixa3D[]; tracos: Traco3D[]; material: string }

export const temPecas3D = (m: Modelo3D) => m.placas.length > 0 || m.caixas.length > 0 || m.tracos.length > 0

/** Nicho em pé: o canto da vista frontal vira o canto da frente; o fundo (parede) fica atrás. */
function caixasDoNicho(n: { L: number; H: number; e: number; D: number; t: number; n: number }, ax: number, ay: number): Caixa3D[] {
  const { L, H, e, D, t } = n
  const Li = L - 2 * e
  const Hi = H - 2 * e
  const c = (Hi - n.n * t) / (n.n + 1)
  const caixa = (x0: number, x1: number, z0: number, z1: number): Caixa3D => ({ x0: ax + x0, x1: ax + x1, y0: ay, y1: ay + D, z0, z1 })
  return [
    caixa(0, e, 0, H),
    caixa(L - e, L, 0, H),
    caixa(e, L - e, 0, e),
    caixa(e, L - e, H - e, H),
    ...Array.from({ length: n.n }, (_, k) => caixa(e, L - e, e + (k + 1) * c + k * t, e + (k + 1) * c + (k + 1) * t)),
    { x0: ax + e, x1: ax + e + Li, y0: ay + D, y1: ay + D + 4, z0: e, z1: H - e, parede: true },
  ]
}

const ESPESSURA_PADRAO = 20
const TOL = 0.5

/** Tiras de saia ao longo das bordas do contorno que ficam na lateral escolhida da caixa. */
function saiasDe(contorno: P[], lados: string, altura: number, esp: number): Saia[] {
  const xs = contorno.map((p) => p.x)
  const ys = contorno.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const out: Saia[] = []
  contorno.forEach((a, i) => {
    const b = contorno[(i + 1) % contorno.length]
    const horizontal = Math.abs(a.y - b.y) < TOL
    const vertical = Math.abs(a.x - b.x) < TOL
    const x0 = Math.min(a.x, b.x)
    const x1 = Math.max(a.x, b.x)
    const y0 = Math.min(a.y, b.y)
    const y1 = Math.max(a.y, b.y)
    if (horizontal && lados.includes('f') && Math.abs(a.y - minY) < TOL) out.push({ x0, x1, y0: minY, y1: minY + esp, altura })
    if (horizontal && lados.includes('t') && Math.abs(a.y - maxY) < TOL) out.push({ x0, x1, y0: maxY - esp, y1: maxY, altura })
    if (vertical && lados.includes('e') && Math.abs(a.x - minX) < TOL) out.push({ x0: minX, x1: minX + esp, y0, y1, altura })
    if (vertical && lados.includes('d') && Math.abs(a.x - maxX) < TOL) out.push({ x0: maxX - esp, x1: maxX, y0, y1, altura })
  })
  return out
}

/** Caixa das linhas/arcos marcados como boca ou fundo da cuba, como polígono (círculo com 64 lados). */
function formaDaCuba(es: Entidade[], qual: 'boca' | 'fundo'): { poly: P[]; redonda: boolean } | null {
  const l = es.filter((e) => e.cuba === qual)
  if (l.length === 0) return null
  const b = l.map(limitesDe)
  const minX = Math.min(...b.map((q) => q.minX))
  const maxX = Math.max(...b.map((q) => q.maxX))
  const minY = Math.min(...b.map((q) => q.minY))
  const maxY = Math.max(...b.map((q) => q.maxY))
  if (l.some((e) => e.tipo === 'arco')) {
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const r = (maxX - minX) / 2
    return { redonda: true, poly: Array.from({ length: 64 }, (_, i) => ({ x: cx + r * Math.cos((i / 64) * 2 * Math.PI), y: cy + r * Math.sin((i / 64) * 2 * Math.PI) })) }
  }
  return { redonda: false, poly: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }] }
}

function molhadasDe(contorno: P[], furos: P[][], zonas: Entidade[]) {
  const out: Placa3D['molhadas'] = []
  for (const z of zonas) {
    const caixa = limitesDe(z)
    const c = recortarNaCaixa(contorno, caixa)
    if (c.length < 3) continue
    const f = furos.map((h) => recortarNaCaixa(h, caixa)).filter((h) => h.length >= 3)
    out.push({ contorno: c, furos: f })
  }
  return out
}

/** Monta o modelo 3D a partir do desenho: só peças do catálogo com dados 3D e polígonos fechados soltos. */
export function modeloDoDesenho(d: Desenho): Modelo3D {
  const placas: Placa3D[] = []
  const caixas: Caixa3D[] = []
  const grupos = new Map<string, { nome: string; tridi: NonNullable<NonNullable<Entidade['peca']>['tridi']>; es: Entidade[] }>()
  const soltas: Entidade[] = []
  const zonasSoltas: Entidade[] = []
  for (const e of d.entidades) {
    if (e.tipo === 'cota') continue
    if (e.peca) {
      if (!e.peca.tridi) continue // vistas, saias e peças de corte não entram no 3D
      const g = grupos.get(e.peca.id) ?? { nome: e.peca.nome, tridi: e.peca.tridi, es: [] }
      g.es.push(e)
      grupos.set(e.peca.id, g)
    } else if (e.zona) zonasSoltas.push(e)
    else soltas.push(e)
  }

  for (const g of grupos.values()) {
    if (g.tridi.nicho) {
      const b = g.es.filter((e) => e.tipo !== 'cota').map(limitesDe)
      if (b.length) caixas.push(...caixasDoNicho(g.tridi.nicho, Math.min(...b.map((q) => q.minX)), Math.min(...b.map((q) => q.minY))))
      continue
    }
    const zonas = g.es.filter((e) => e.zona)
    const resto = g.es.filter((e) => !e.zona)
    const contornos = resto.filter(ehContorno)
    if (contornos.length === 0) continue
    const principal = contornos.reduce((a, b) => (areaMm2(b) > areaMm2(a) ? b : a))
    const furos = resto
      .filter((e) => e !== principal && (e.tipo === 'circulo' || ehContorno(e)) && dentro(e, principal))
      .map(pontosDe)
    const contorno = pontosDe(principal)
    const s = g.tridi.saia
    // Recorte grande (lado menor >= 100 mm) com profundidade informada = cuba com bacia
    const cubas = g.tridi.cubaProf
      ? furos
          .filter((f) => {
            const xs = f.map((p) => p.x)
            const ys = f.map((p) => p.y)
            return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= 100
          })
          .map((f) => ({ contorno: f, prof: g.tridi.cubaProf! }))
      : []
    const boca = g.tridi.bacia ? formaDaCuba(resto, 'boca') : null
    const fundo = g.tridi.bacia ? formaDaCuba(resto, 'fundo') : null
    const bacia =
      g.tridi.bacia && boca
        ? { tipo: g.tridi.bacia.tipo, prof: g.tridi.bacia.prof, boca: boca.poly, fundo: fundo?.poly ?? null, redonda: boca.redonda }
        : undefined
    const esp = g.tridi.espelho
    if (esp) {
      const xs = contorno.map((q) => q.x)
      const ys = contorno.map((q) => q.y)
      const yMax = Math.max(...ys)
      caixas.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: yMax - esp.esp, y1: yMax, z0: g.tridi.espessura, z1: g.tridi.espessura + esp.altura })
    }
    placas.push({
      nome: g.nome,
      contorno,
      furos,
      cubas,
      borda: g.tridi.borda ?? 0,
      bordaLados: g.tridi.bordaLados ?? 'ftde',
      ...(g.tridi.pingadeira ? { pingadeiraY: Math.min(...contorno.map((q) => q.y)) + g.tridi.pingadeira } : {}),
      ...(bacia ? { bacia } : {}),
      espessura: g.tridi.espessura,
      saias: s ? saiasDe(contorno, s.lados, s.altura, s.esp) : [],
      molhadas: molhadasDe(contorno, furos, zonas),
    })
  }

  // Desenhos livres: formas fechadas viram blocos (altura padrão 20 mm); um desenho fechado dentro de outro
  // (e não mais alto) é um furo. Linhas, arcos e polilinhas abertas viram parede (com altura) ou linha.
  const ehFechada = (e: Entidade) => ehContorno(e) || e.tipo === 'circulo'
  const elev = (e: Entidade) => e.elev3d ?? 0
  const fechadas = soltas.filter(ehFechada)
  for (const c of fechadas) {
    const paiDe = (f: Entidade) => fechadas.find((o) => o !== f && areaMm2(o) > areaMm2(f) && dentro(f, o) && elev(f) <= elev(o) + 0.01)
    if (paiDe(c)) continue
    const furos = fechadas.filter((o) => o !== c && areaMm2(o) < areaMm2(c) && dentro(o, c) && elev(o) <= elev(c) + 0.01 && paiDe(o) === c).map(pontosDe)
    const cb = limitesDe(c)
    const zonas = zonasSoltas.filter((z) => {
      const b = limitesDe(z)
      const mx = (b.minX + b.maxX) / 2
      const my = (b.minY + b.maxY) / 2
      return mx >= cb.minX && mx <= cb.maxX && my >= cb.minY && my <= cb.maxY
    })
    const contorno = pontosDe(c)
    const altura = c.altura3d ?? ESPESSURA_PADRAO
    placas.push({ nome: 'Desenho livre', contorno, furos, cubas: [], borda: 0, bordaLados: 'ftde', espessura: altura, z0: elev(c), saias: [], molhadas: molhadasDe(contorno, furos, zonas) })
  }

  const tracos: Traco3D[] = []
  for (const e of soltas) {
    const z0 = elev(e)
    const altura = e.altura3d ?? 0
    if (e.tipo === 'linha') tracos.push({ pts: [e.inicio, e.fim], fechado: false, z0, altura })
    else if (e.tipo === 'polilinha' && !e.fechada) tracos.push({ pts: e.pontos, fechado: false, z0, altura })
    else if (e.tipo === 'arco') tracos.push({ pts: pontosAproximados(e, 48), fechado: false, z0, altura })
  }
  return { placas, caixas, tracos, material: d.material ?? '' }
}
