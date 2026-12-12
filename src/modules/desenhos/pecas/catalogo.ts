import type { Entidade, Ponto } from '../types'

export type Valores = Record<string, number>

export type CampoPeca = {
  id: string
  rotulo: string
  padrao: number
  /** Valor mínimo aceito (padrão: 1) */
  min?: number
  /** Se existir, o campo vira uma lista de opções */
  opcoes?: { valor: number; rotulo: string }[]
  dica?: string
}

/** Objeto gerado; `cotar` marca o que recebe cotas automáticas ao inserir. */
export type ItemGerado = { e: Entidade; cotar?: boolean }

export type PecaCatalogo = {
  id: string
  nome: string
  descricao: string
  campos: CampoPeca[]
  /** Gera os objetos com o canto inferior esquerdo da peça em (0, 0). Medidas em mm. */
  gerar: (v: Valores) => ItemGerado[]
}

// ---- construtores (os ids reais são criados na hora de inserir) ----
const ID = 'tmp'
const retangulo = (x: number, y: number, w: number, h: number, cotar = false): ItemGerado => ({
  e: { id: ID, tipo: 'retangulo', canto1: { x, y }, canto2: { x: x + w, y: y + h } },
  cotar,
})
const circulo = (x: number, y: number, r: number): ItemGerado => ({
  e: { id: ID, tipo: 'circulo', centro: { x, y }, raio: r },
})
const linha = (x1: number, y1: number, x2: number, y2: number): ItemGerado => ({
  e: { id: ID, tipo: 'linha', inicio: { x: x1, y: y1 }, fim: { x: x2, y: y2 } },
})
const poligono = (pontos: Ponto[], cotar = true): ItemGerado => ({
  e: { id: ID, tipo: 'polilinha', pontos, fechada: true },
  cotar,
})

const campo = (id: string, rotulo: string, padrao: number, extra: Partial<CampoPeca> = {}): CampoPeca => ({
  id,
  rotulo,
  padrao,
  ...extra,
})

/** Garante que o valor está entre min e max (evita peças impossíveis). */
const limitar = (n: number, min: number, max = Infinity) => Math.min(max, Math.max(min, n))

const bancada: PecaCatalogo = {
  id: 'bancada',
  nome: 'Bancada retangular',
  descricao: 'Tampo reto de pia, cozinha ou balcão.',
  campos: [campo('largura', 'Largura', 2000), campo('profundidade', 'Profundidade', 600)],
  gerar: (v) => [retangulo(0, 0, v.largura, v.profundidade, true)],
}

const lavatorio: PecaCatalogo = {
  id: 'lavatorio',
  nome: 'Lavatório com cuba',
  descricao: 'Bancada com recorte da cuba (retangular ou redonda) e furo da torneira.',
  campos: [
    campo('largura', 'Largura', 1200),
    campo('profundidade', 'Profundidade', 550),
    campo('tipoCuba', 'Cuba', 1, {
      opcoes: [
        { valor: 1, rotulo: 'Retangular' },
        { valor: 2, rotulo: 'Redonda' },
      ],
    }),
    campo('cubaLargura', 'Largura da cuba', 400, { dica: 'Na cuba redonda é o diâmetro' }),
    campo('cubaProfundidade', 'Profund. da cuba', 300, { dica: 'Só para cuba retangular' }),
    campo('recuo', 'Recuo frontal', 120, { min: 0, dica: 'Da frente da bancada até a cuba' }),
    campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: '0 = sem furo' }),
  ],
  gerar: (v) => {
    const L = v.largura
    const P = v.profundidade
    const redonda = v.tipoCuba === 2
    const cw = limitar(v.cubaLargura, 1, L)
    const cp = redonda ? cw : limitar(v.cubaProfundidade, 1, P)
    const recuo = limitar(v.recuo, 0, P - cp)
    const x0 = v.cubaX > 0 ? limitar(v.cubaX, 0, L - cw) : (L - cw) / 2
    const cx = x0 + cw / 2

    const itens: ItemGerado[] = [retangulo(0, 0, L, P, true)]
    itens.push(redonda ? circulo(cx, recuo + cw / 2, cw / 2) : retangulo(x0, recuo, cw, cp))
    if (v.torneira > 0) {
      // No meio da faixa de pedra entre o fundo da cuba e o fundo da bancada
      const yTorneira = (recuo + cp + P) / 2
      itens.push(circulo(cx, yTorneira, v.torneira / 2))
    }
    return itens
  },
}

const prateleira: PecaCatalogo = {
  id: 'prateleira',
  nome: 'Prateleira',
  descricao: 'Prateleira de pedra retangular.',
  campos: [campo('largura', 'Largura', 800), campo('profundidade', 'Profundidade', 250)],
  gerar: (v) => [retangulo(0, 0, v.largura, v.profundidade, true)],
}

const soleira: PecaCatalogo = {
  id: 'soleira',
  nome: 'Soleira',
  descricao: 'Peça de soleira de porta ou degrau.',
  campos: [campo('comprimento', 'Comprimento', 900), campo('largura', 'Largura', 150)],
  gerar: (v) => [retangulo(0, 0, v.comprimento, v.largura, true)],
}

const peitoril: PecaCatalogo = {
  id: 'peitoril',
  nome: 'Peitoril',
  descricao: 'Peitoril de janela, com linha da pingadeira.',
  campos: [
    campo('comprimento', 'Comprimento', 1200),
    campo('largura', 'Largura', 200),
    campo('pingadeira', 'Pingadeira (recuo)', 20, { min: 0, dica: 'Distância da borda frontal. 0 = sem' }),
  ],
  gerar: (v) => {
    const itens: ItemGerado[] = [retangulo(0, 0, v.comprimento, v.largura, true)]
    if (v.pingadeira > 0 && v.pingadeira < v.largura) {
      itens.push(linha(0, v.pingadeira, v.comprimento, v.pingadeira))
    }
    return itens
  },
}

const bancadaL: PecaCatalogo = {
  id: 'bancada-l',
  nome: 'Bancada em L',
  descricao: 'Dois braços em L: o longo na base e o curto subindo pela esquerda.',
  campos: [
    campo('comprimentoA', 'Braço longo (A)', 2400),
    campo('profundidadeA', 'Profund. do braço A', 600),
    campo('comprimentoB', 'Braço curto (B)', 1800),
    campo('profundidadeB', 'Profund. do braço B', 600),
  ],
  gerar: (v) => {
    const B = v.comprimentoB
    const pA = limitar(v.profundidadeA, 1, B - 1)
    const pB = limitar(v.profundidadeB, 1, v.comprimentoA - 1)
    const A = v.comprimentoA
    return [
      poligono([
        { x: 0, y: 0 },
        { x: A, y: 0 },
        { x: A, y: pA },
        { x: pB, y: pA },
        { x: pB, y: B },
        { x: 0, y: B },
      ]),
    ]
  },
}

const bancadaU: PecaCatalogo = {
  id: 'bancada-u',
  nome: 'Bancada em U',
  descricao: 'Base com dois braços laterais.',
  campos: [
    campo('largura', 'Largura total (A)', 3000),
    campo('profundidadeBase', 'Profund. da base', 600),
    campo('alturaEsq', 'Braço esquerdo (B)', 2000),
    campo('alturaDir', 'Braço direito (C)', 2000),
    campo('profundidadeLados', 'Profund. dos lados', 600),
  ],
  gerar: (v) => {
    const A = v.largura
    const pL = limitar(v.profundidadeLados, 1, (A - 2) / 2)
    const pB = v.profundidadeBase
    const B = limitar(v.alturaEsq, pB + 1)
    const C = limitar(v.alturaDir, pB + 1)
    return [
      poligono([
        { x: 0, y: 0 },
        { x: A, y: 0 },
        { x: A, y: C },
        { x: A - pL, y: C },
        { x: A - pL, y: pB },
        { x: pL, y: pB },
        { x: pL, y: B },
        { x: 0, y: B },
      ]),
    ]
  },
}

export const CATALOGO: PecaCatalogo[] = [
  bancada,
  lavatorio,
  prateleira,
  soleira,
  peitoril,
  bancadaL,
  bancadaU,
]

/** Converte os textos digitados em números, usando o padrão quando inválido ou abaixo do mínimo. */
export function lerValores(peca: PecaCatalogo, textos: Record<string, string>): Valores {
  const v: Valores = {}
  for (const c of peca.campos) {
    const n = parseFloat((textos[c.id] ?? '').replace(',', '.'))
    v[c.id] = Number.isFinite(n) && n >= (c.min ?? 1) ? n : c.padrao
  }
  return v
}
