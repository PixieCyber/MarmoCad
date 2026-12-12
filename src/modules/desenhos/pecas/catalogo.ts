import type { Entidade, GrupoPeca, Ponto } from '../types'
import { limitesDe, transladar } from '../engine/selecao'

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
  /** Se existir, o campo só aparece quando devolve true (com os valores atuais da peça) */
  visivel?: (v: Valores) => boolean
}

/** Objeto gerado; `cotar` marca o que recebe cotas automáticas ao inserir. */
export type ItemGerado = {
  e: Entidade
  cotar?: boolean
  /** Peça separada dentro da mesma inserção (ex.: saia, espelho): vira outro grupo, com o próprio item na lista de peças. */
  grupo?: string
  /** Nome da peça separada na lista (vários grupos podem ter o mesmo nome: peças iguais somam a quantidade). Padrão: o próprio `grupo`. */
  grupoNome?: string
  /** Dados para o 3D, guardados no grupo da peça (use no contorno principal) */
  meta?: NonNullable<GrupoPeca['tridi']>
}

/** Itens que o marmorista pode deixar "a critério dele" em cada peça. */
export const CRITERIOS_MARMORISTA = [
  'Medidas finais (conferir no local)',
  'Posição da cuba',
  'Furo da torneira e do ralo',
  'Caimento da água',
  'Acabamento das bordas',
  'Pingadeira e frisos',
  'Emendas e junções',
] as const

export type GrupoCatalogo = 'pecas' | 'lavatorios' | 'nichos'

export type PecaCatalogo = {
  id: string
  nome: string
  /** Em que seção do painel aparece */
  grupo: GrupoCatalogo
  /** Nome curto do botão (quando o nome da peça é longo) */
  curto?: string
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

const arco = (x: number, y: number, r: number, a0: number, a1: number): ItemGerado => ({
  e: { id: ID, tipo: 'arco', centro: { x, y }, raio: r, anguloInicio: a0, anguloFim: a1 },
})
/** Círculo só de referência (feito com dois arcos): não é recorte, então não desconta a área da peça. */
const circuloRef = (x: number, y: number, r: number): ItemGerado[] => [arco(x, y, r, 0, 180), arco(x, y, r, 180, 360)]
/** Retângulo só de referência (quatro linhas): não desconta a área da peça. */
const retanguloRef = (x: number, y: number, w: number, h: number): ItemGerado[] => [
  linha(x, y, x + w, y),
  linha(x + w, y, x + w, y + h),
  linha(x + w, y + h, x, y + h),
  linha(x, y + h, x, y),
]
/** Marca linhas/arcos como boca ou fundo de uma cuba (o 3D monta a bacia com elas). */
const marca = (itens: ItemGerado[], qual: 'boca' | 'fundo'): ItemGerado[] =>
  itens.map((i) => (i.e.tipo === 'linha' || i.e.tipo === 'arco' ? { ...i, e: { ...i.e, cuba: qual } } : i))
/** Tira pontos repetidos em sequência (quando o recorte encosta na borda). */
const semRepetidos = (pts: Ponto[]): Ponto[] =>
  pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length]
    return p.x !== q.x || p.y !== q.y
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
  grupo: 'pecas',
  descricao: 'Tampo reto de pia, cozinha ou balcão.',
  campos: [campo('largura', 'Largura', 2000), campo('profundidade', 'Profundidade', 600)],
  gerar: (v) => [retangulo(0, 0, v.largura, v.profundidade, true)],
}

const lavatorio: PecaCatalogo = {
  id: 'lavatorio',
  nome: 'Lavatório com cuba',
  grupo: 'lavatorios',
  curto: 'Recorte simples',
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
  grupo: 'pecas',
  descricao: 'Prateleira de pedra retangular.',
  campos: [campo('largura', 'Largura', 800), campo('profundidade', 'Profundidade', 250)],
  gerar: (v) => [retangulo(0, 0, v.largura, v.profundidade, true)],
}

const soleira: PecaCatalogo = {
  id: 'soleira',
  nome: 'Soleira',
  grupo: 'pecas',
  descricao: 'Peça de soleira de porta ou degrau.',
  campos: [campo('comprimento', 'Comprimento', 900), campo('largura', 'Largura', 150)],
  gerar: (v) => [retangulo(0, 0, v.comprimento, v.largura, true)],
}

const peitoril: PecaCatalogo = {
  id: 'peitoril',
  nome: 'Peitoril',
  grupo: 'pecas',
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
  grupo: 'pecas',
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
  grupo: 'pecas',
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


// ---------------------------------------------------------------------------
// Lavatórios por tipo de cuba (vista de cima; a frente da bancada é a parte de baixo do desenho)
// ---------------------------------------------------------------------------

const OPCOES_FORMA = [
  { valor: 1, rotulo: 'Retangular' },
  { valor: 2, rotulo: 'Redonda' },
]

/** Posição e tamanho da cuba (medida externa) dentro da bancada. */
function cubaNaBancada(v: Valores) {
  const L = v.largura
  const P = v.profundidade
  const redonda = v.tipoCuba === 2
  const cw = limitar(v.cubaLargura, 1, L)
  const cp = redonda ? cw : limitar(v.cubaProfundidade, 1, P)
  const recuo = limitar(v.recuo, 0, P - cp)
  const x0 = v.cubaX > 0 ? limitar(v.cubaX, 0, L - cw) : (L - cw) / 2
  return { L, P, redonda, cw, cp, recuo, x0, cx: x0 + cw / 2 }
}

/** Furo da torneira, no meio da faixa de pedra atrás da cuba. */
function furoTorneira(v: Valores, cx: number, yFundoCuba: number, P: number): ItemGerado[] {
  if (!(v.torneira > 0)) return []
  const r = limitar(v.torneira, 1, P) / 2
  // Se a faixa de pedra for estreita, o furo encosta no fundo da bancada, mas nunca sai dela
  return [circulo(cx, limitar((yFundoCuba + P) / 2, r, P - r), r)]
}

/**
 * Cuba de embutir e de sobrepor: a pedra recebe um recorte MENOR que a cuba,
 * e a borda da cuba descansa sobre a pedra. O contorno da cuba aparece só como referência.
 */
function lavatorioComApoio(cfg: {
  id: string
  nome: string
  curto: string
  descricao: string
  rotuloApoio: string
  dicaApoio: string
  apoioPadrao: number
}): PecaCatalogo {
  return {
    id: cfg.id,
    nome: cfg.nome,
    grupo: 'lavatorios',
    curto: cfg.curto,
    descricao: cfg.descricao,
    campos: [
      campo('largura', 'Largura', 1200),
      campo('profundidade', 'Profundidade', 550),
      campo('tipoCuba', 'Cuba', 1, { opcoes: OPCOES_FORMA }),
      campo('cubaLargura', 'Largura da cuba', 500, { dica: 'Medida EXTERNA da cuba (com a borda). Na redonda é o diâmetro' }),
      campo('cubaProfundidade', 'Profund. da cuba', 350, { dica: 'Medida externa. Só para cuba retangular' }),
      campo('apoio', cfg.rotuloApoio, cfg.apoioPadrao, { dica: cfg.dicaApoio }),
      campo('recuo', 'Recuo frontal', 100, { min: 0, dica: 'Da frente da bancada até a cuba' }),
      campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada' }),
      campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: '0 = sem furo' }),
    ],
    gerar: (v) => {
      const c = cubaNaBancada(v)
      const apoio = limitar(v.apoio, 1, Math.min(c.cw, c.cp) / 2 - 1)
      const itens: ItemGerado[] = [retangulo(0, 0, c.L, c.P, true)]
      if (c.redonda) {
        itens.push(circulo(c.cx, c.recuo + c.cw / 2, c.cw / 2 - apoio))
        itens.push(...circuloRef(c.cx, c.recuo + c.cw / 2, c.cw / 2))
      } else {
        itens.push(retangulo(c.x0 + apoio, c.recuo + apoio, c.cw - 2 * apoio, c.cp - 2 * apoio))
        itens.push(...retanguloRef(c.x0, c.recuo, c.cw, c.cp))
      }
      itens.push(...furoTorneira(v, c.cx, c.recuo + c.cp, c.P))
      return itens
    },
  }
}

const lavEmbutir = lavatorioComApoio({
  id: 'lav-embutir',
  nome: 'Lavatório com cuba de embutir',
  curto: 'Cuba de embutir',
  descricao: 'A cuba entra no recorte da pedra e a borda dela apoia na bancada. A linha fina é a cuba.',
  rotuloApoio: 'Apoio da borda',
  dicaApoio: 'Quanto de pedra segura a borda da cuba, de cada lado. Recorte = cuba menos 2× este valor',
  apoioPadrao: 15,
})

const lavSobrepor = lavatorioComApoio({
  id: 'lav-sobrepor',
  nome: 'Lavatório com cuba de sobrepor',
  curto: 'Cuba de sobrepor',
  descricao: 'A cuba fica por cima da pedra, com a borda maior que o recorte. A linha fina é a cuba.',
  rotuloApoio: 'Sobreposição da borda',
  dicaApoio: 'Quanto a borda da cuba cobre a pedra, de cada lado. Recorte = cuba menos 2× este valor',
  apoioPadrao: 25,
})

const lavSemEncaixe: PecaCatalogo = {
  id: 'lav-semi-encaixe',
  nome: 'Lavatório com cuba de semi-encaixe',
  grupo: 'lavatorios',
  curto: 'Cuba de semi-encaixe',
  descricao: 'A bancada tem um recorte aberto na frente e a cuba avança para fora da borda. A linha fina é a cuba.',
  campos: [
    campo('largura', 'Largura', 1200),
    campo('profundidade', 'Profundidade', 550),
    campo('cubaLargura', 'Largura da cuba', 500),
    campo('cubaProfundidade', 'Profund. da cuba', 450, { dica: 'Profundidade total da cuba' }),
    campo('projecao', 'Quanto sai na frente', 120, { min: 0, dica: 'Parte da cuba que passa da frente da bancada' }),
    campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: '0 = sem furo' }),
  ],
  gerar: (v) => {
    const L = v.largura
    const P = v.profundidade
    const cw = limitar(v.cubaLargura, 1, L)
    const cp = limitar(v.cubaProfundidade, 2, 20000)
    const x0 = v.cubaX > 0 ? limitar(v.cubaX, 0, L - cw) : (L - cw) / 2
    // Fundo do recorte (medido da frente da bancada): o resto da cuba fica para fora
    const fundo = limitar(cp - v.projecao, 1, P - 1)
    const sai = cp - fundo // quanto a cuba passa da frente (>= 0)
    const y = sai // a peça sobe `sai` para tudo ficar a partir de 0
    const contorno = semRepetidos([
      { x: 0, y },
      { x: x0, y },
      { x: x0, y: y + fundo },
      { x: x0 + cw, y: y + fundo },
      { x: x0 + cw, y },
      { x: L, y },
      { x: L, y: y + P },
      { x: 0, y: y + P },
    ])
    return [
      poligono(contorno),
      ...marca(retanguloRef(x0, y + fundo - cp, cw, cp), 'boca'),
      ...furoTorneira(v, x0 + cw / 2, y + fundo, y + P),
    ]
  },
}

const lavApoio: PecaCatalogo = {
  id: 'lav-apoio',
  nome: 'Lavatório com cuba de apoio',
  grupo: 'lavatorios',
  curto: 'Cuba de apoio',
  descricao: 'A cuba fica em cima da bancada. A pedra só tem o furo do ralo e o da torneira. A linha fina é a cuba.',
  campos: [
    campo('largura', 'Largura', 1000),
    campo('profundidade', 'Profundidade', 550),
    campo('tipoCuba', 'Cuba', 2, { opcoes: OPCOES_FORMA }),
    campo('cubaLargura', 'Largura da cuba', 380, { dica: 'Medida externa. Na redonda é o diâmetro' }),
    campo('cubaProfundidade', 'Profund. da cuba', 300, { dica: 'Só para cuba retangular' }),
    campo('recuo', 'Recuo frontal', 60, { min: 0, dica: 'Da frente da bancada até a cuba' }),
    campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada' }),
    campo('ralo', 'Furo do ralo Ø', 40, { min: 0, dica: 'No centro da cuba. 0 = sem furo' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: '0 = sem furo' }),
  ],
  gerar: (v) => {
    const c = cubaNaBancada(v)
    const cy = c.recuo + c.cp / 2
    const itens: ItemGerado[] = [retangulo(0, 0, c.L, c.P, true)]
    itens.push(...marca(c.redonda ? circuloRef(c.cx, cy, c.cw / 2) : retanguloRef(c.x0, c.recuo, c.cw, c.cp), 'boca'))
    if (v.ralo > 0) itens.push(circulo(c.cx, cy, limitar(v.ralo, 1, Math.min(c.cw, c.cp)) / 2))
    itens.push(...furoTorneira(v, c.cx, c.recuo + c.cp, c.P))
    return itens
  },
}

/** Bacia esculpida na pedra: boca, fundo menor e as quatro arestas que ligam os dois (só referência). */
function bacia(x: number, y: number, w: number, h: number, folga: number): ItemGerado[] {
  const f = limitar(folga, 0, Math.min(w, h) / 2 - 5)
  const fx = x + f
  const fy = y + f
  const fw = w - 2 * f
  const fh = h - 2 * f
  const itens = [...marca(retanguloRef(x, y, w, h), 'boca')]
  if (f > 0) {
    itens.push(...marca(retanguloRef(fx, fy, fw, fh), 'fundo'))
    itens.push(linha(x, y, fx, fy), linha(x + w, y, fx + fw, fy), linha(x + w, y + h, fx + fw, fy + fh), linha(x, y + h, fx, fy + fh))
  }
  return itens
}

const lavEsculpida: PecaCatalogo = {
  id: 'lav-esculpida',
  nome: 'Lavatório com cuba esculpida',
  grupo: 'lavatorios',
  curto: 'Cuba esculpida',
  descricao: 'A cuba é esculpida na própria pedra (peça maciça). Linhas finas: boca, fundo e paredes inclinadas.',
  campos: [
    campo('largura', 'Largura', 1200),
    campo('profundidade', 'Profundidade', 550),
    campo('cubaLargura', 'Largura da boca', 500, { dica: 'Abertura da cuba, na face de cima' }),
    campo('cubaProfundidade', 'Profund. da boca', 350),
    campo('folga', 'Inclinação das paredes', 60, { min: 0, dica: 'O fundo é menor que a boca esta medida em cada lado. 0 = parede reta' }),
    campo('recuo', 'Recuo frontal', 100, { min: 0, dica: 'Da frente da bancada até a boca' }),
    campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada' }),
    campo('ralo', 'Ralo Ø', 40, { min: 0, dica: '0 = sem ralo' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: '0 = sem furo' }),
  ],
  gerar: (v) => {
    const c = cubaNaBancada({ ...v, tipoCuba: 1 })
    const f = limitar(v.folga, 0, Math.min(c.cw, c.cp) / 2 - 5)
    const itens: ItemGerado[] = [retangulo(0, 0, c.L, c.P, true)]
    itens.push(...bacia(c.x0, c.recuo, c.cw, c.cp, f))
    if (v.ralo > 0) {
      const r = limitar(v.ralo, 1, Math.min(c.cw, c.cp) - 2 * f) / 2
      itens.push(...circuloRef(c.cx, c.recuo + c.cp / 2, r))
    }
    itens.push(...furoTorneira(v, c.cx, c.recuo + c.cp, c.P))
    return itens
  },
}

const lavParede: PecaCatalogo = {
  id: 'lav-parede',
  nome: 'Lavatório com cuba de parede',
  grupo: 'lavatorios',
  curto: 'Cuba de parede',
  descricao: 'Peça maciça fixada na parede, com a cuba esculpida. O lado de cima do desenho é a parede.',
  campos: [
    campo('largura', 'Largura', 500),
    campo('profundidade', 'Profundidade', 400, { dica: 'Da frente até a parede' }),
    campo('parede', 'Espessura das bordas', 40, { dica: 'Pedra nas laterais e na frente da cuba' }),
    campo('traseira', 'Espessura junto à parede', 70, { dica: 'Pedra atrás da cuba, onde fica a torneira' }),
    campo('folga', 'Inclinação das paredes', 25, { min: 0, dica: '0 = parede reta' }),
    campo('ralo', 'Ralo Ø', 40, { min: 0, dica: '0 = sem ralo' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: 'Na pedra junto à parede. 0 = sem furo' }),
  ],
  gerar: (v) => {
    const L = v.largura
    const P = v.profundidade
    const lado = limitar(v.parede, 1, (L - 10) / 2)
    const tras = limitar(v.traseira, 1, P - lado - 10)
    const bw = L - 2 * lado
    const bh = P - lado - tras
    const f = limitar(v.folga, 0, Math.min(bw, bh) / 2 - 5)
    const itens: ItemGerado[] = [retangulo(0, 0, L, P, true)]
    itens.push(...bacia(lado, lado, bw, bh, f))
    if (v.ralo > 0) {
      const r = limitar(v.ralo, 1, Math.min(bw, bh) - 2 * f) / 2
      itens.push(...circuloRef(L / 2, lado + bh / 2, r))
    }
    if (v.torneira > 0 && v.torneira < tras) itens.push(circulo(L / 2, P - tras / 2, v.torneira / 2))
    return itens
  },
}

// ---------------------------------------------------------------------------
// Vista frontal e corte dos lavatórios (1º diedro, como no desenho técnico brasileiro):
// a vista frontal fica ACIMA da planta, alinhada com ela, e o corte (pelo centro da cuba)
// fica à direita da frontal, com o fundo da bancada voltado para a frontal.
// Tudo é só referência (linhas e cotas): não muda a lista de peças.
// ---------------------------------------------------------------------------

type Perfis = {
  /** Vista frontal: x igual ao da planta, z = altura (0 = face de baixo da pedra) */
  frontal: ItemGerado[]
  /** Corte: s = distância a partir do fundo da bancada, z = altura */
  corte: ItemGerado[]
}

const trilha = (pontos: Ponto[]): ItemGerado => ({ e: { id: ID, tipo: 'polilinha', pontos, fechada: false } })
const cotaV = (p1: Ponto, p2: Ponto, offset: number): ItemGerado => ({ e: { id: ID, tipo: 'cota', p1, p2, offset } })
/** Distância das cotas verticais ao desenho (mm) */
const AFASTA_COTA = 80
/** Espaço entre a planta, a vista frontal e o corte (mm) */
const VAO_VISTAS = 150

/** Cuba de embutir e de sobrepor: dois blocos de pedra e a cuba com a borda por cima. */
function perfisEncaixe(v: Valores, alturaBorda: number): Perfis {
  const c = cubaNaBancada(v)
  const apoio = limitar(v.apoio, 1, Math.min(c.cw, c.cp) / 2 - 1)
  const e = limitar(v.espessura, 1, 2000)
  const hc = limitar(v.alturaCuba, 1, 2000)
  const S = (y: number) => c.P - y
  const sF = S(c.recuo)
  const sB = S(c.recuo + c.cp)
  const sFi = S(c.recuo + apoio)
  const sBi = S(c.recuo + c.cp - apoio)
  return {
    frontal: [...retanguloRef(0, 0, c.L, e), ...retanguloRef(c.x0, e, c.cw, alturaBorda)],
    corte: [
      ...retanguloRef(sFi, 0, c.P - sFi, e),
      ...retanguloRef(0, 0, sBi, e),
      trilha([
        { x: sF, y: e },
        { x: sF, y: e + alturaBorda },
        { x: sFi, y: e + alturaBorda },
        { x: sFi, y: e - hc },
        { x: sBi, y: e - hc },
        { x: sBi, y: e + alturaBorda },
        { x: sB, y: e + alturaBorda },
        { x: sB, y: e },
      ]),
      cotaV({ x: 0, y: 0 }, { x: 0, y: e }, AFASTA_COTA),
      cotaV({ x: c.P, y: e - hc }, { x: c.P, y: e }, -AFASTA_COTA),
    ],
  }
}

function perfisApoio(v: Valores): Perfis {
  const c = cubaNaBancada(v)
  const e = limitar(v.espessura, 1, 2000)
  const hc = limitar(v.alturaCuba, 1, 2000)
  const cy = c.recuo + c.cp / 2
  const sc = c.P - cy
  // Cuba redonda: tigela (fundo mais estreito). Retangular: caixa.
  const tigela = (centro: number, largura: number): ItemGerado[] => [
    trilha([
      { x: centro - largura / 2, y: e + hc },
      { x: centro - largura * 0.3, y: e },
      { x: centro + largura * 0.3, y: e },
      { x: centro + largura / 2, y: e + hc },
    ]),
    linha(centro - largura / 2, e + hc, centro + largura / 2, e + hc),
  ]
  const ralo = v.ralo > 0 ? limitar(v.ralo, 1, Math.min(c.cw, c.cp)) / 2 : 0
  return {
    frontal: [...retanguloRef(0, 0, c.L, e), ...(c.redonda ? tigela(c.cx, c.cw) : retanguloRef(c.x0, e, c.cw, hc))],
    corte: [
      ...retanguloRef(0, 0, c.P, e),
      ...(ralo > 0 ? [linha(sc - ralo, 0, sc - ralo, e), linha(sc + ralo, 0, sc + ralo, e)] : []),
      ...(c.redonda ? tigela(sc, c.cp) : retanguloRef(sc - c.cp / 2, e, c.cp, hc)),
      cotaV({ x: 0, y: 0 }, { x: 0, y: e }, AFASTA_COTA),
      cotaV({ x: c.P, y: e }, { x: c.P, y: e + hc }, -AFASTA_COTA),
    ],
  }
}

function perfisSemiEncaixe(v: Valores): Perfis {
  const L = v.largura
  const P = v.profundidade
  const cw = limitar(v.cubaLargura, 1, L)
  const cp = limitar(v.cubaProfundidade, 2, 20000)
  const x0 = v.cubaX > 0 ? limitar(v.cubaX, 0, L - cw) : (L - cw) / 2
  const fundo = limitar(cp - v.projecao, 1, P - 1)
  const e = limitar(v.espessura, 1, 2000)
  const hc = limitar(v.alturaCuba, 1, 2000)
  const sB = P - fundo
  const ponta = Math.max(P, sB + cp)
  return {
    frontal: [
      ...(x0 > 0 ? retanguloRef(0, 0, x0, e) : []),
      ...(x0 + cw < L ? retanguloRef(x0 + cw, 0, L - x0 - cw, e) : []),
      ...retanguloRef(x0, e - hc, cw, hc),
    ],
    corte: [
      ...retanguloRef(0, 0, sB, e),
      trilha([
        { x: sB, y: e },
        { x: sB, y: e - hc },
        { x: sB + cp, y: e - hc },
        { x: sB + cp, y: e },
      ]),
      cotaV({ x: 0, y: 0 }, { x: 0, y: e }, AFASTA_COTA),
      cotaV({ x: ponta, y: e - hc }, { x: ponta, y: e }, -AFASTA_COTA),
    ],
  }
}

/** Bloco maciço com a bacia esculpida: o corte mostra a pedra e o formato da bacia. */
function perfilBloco(v: Valores, sFrente: number, sFundo: number, folga: number, parede: boolean): Perfis {
  const L = v.largura
  const P = v.profundidade
  const e = limitar(v.espessura, 2, 2000)
  const hb = limitar(v.alturaCuba, 1, e - 1)
  const f = limitar(folga, 0, Math.min(sFrente - sFundo, e) / 2 - 1)
  return {
    frontal: retanguloRef(0, 0, L, e),
    corte: [
      trilha([
        { x: 0, y: 0 },
        { x: P, y: 0 },
        { x: P, y: e },
        { x: sFrente, y: e },
        { x: sFrente - f, y: e - hb },
        { x: sFundo + f, y: e - hb },
        { x: sFundo, y: e },
        { x: 0, y: e },
        { x: 0, y: 0 },
      ]),
      ...(parede ? [linha(0, -60, 0, e + 60)] : []),
      cotaV({ x: 0, y: 0 }, { x: 0, y: e }, AFASTA_COTA),
      cotaV({ x: P, y: e - hb }, { x: P, y: e }, -AFASTA_COTA),
    ],
  }
}

function perfisEsculpida(v: Valores): Perfis {
  const c = cubaNaBancada({ ...v, tipoCuba: 1 })
  return perfilBloco(v, c.P - c.recuo, c.P - c.recuo - c.cp, v.folga, false)
}

function perfisParede(v: Valores): Perfis {
  const P = v.profundidade
  const lado = limitar(v.parede, 1, (v.largura - 10) / 2)
  const tras = limitar(v.traseira, 1, P - lado - 10)
  return perfilBloco(v, P - lado, tras, v.folga, true)
}

// ---------------------------------------------------------------------------
// Lavatório com bancada chanfrada: um lado curto, um chanfro e a parte inteira (onde fica a cuba).
// Saia e espelho saem como peças separadas, desenhadas abaixo da planta.
// ---------------------------------------------------------------------------

/** Espaço entre a planta e as peças separadas (saia e espelho), em mm */
const VAO_AVULSAS = 350

function medidasChanfrado(v: Valores) {
  const L = v.largura
  const P = v.profundidade
  const lado = limitar(v.ladoCurto, 0, L - 51)
  const chanfro = limitar(v.chanfro, 0, L - lado - 50)
  const profLado = limitar(v.profLado, 1, P)
  const xi = lado + chanfro // onde começa a parte inteira
  const cw = limitar(v.cubaLargura, 1, L - xi)
  const cp = limitar(v.cubaProfundidade, 1, P)
  const recuo = limitar(v.recuo, 0, P - cp)
  const x0 = v.cubaX > 0 ? limitar(v.cubaX, xi, L - cw) : xi + (L - xi - cw) / 2
  return { L, P, lado, chanfro, profLado, xi, cw, cp, recuo, x0, cx: x0 + cw / 2, esculpida: v.tipoCuba === 2 }
}

const lavChanfrado: PecaCatalogo = {
  id: 'lav-chanfrado',
  nome: 'Lavatório com bancada chanfrada',
  grupo: 'lavatorios',
  curto: 'Bancada chanfrada',
  descricao:
    'Bancada com um lado mais curto, chanfro e parte inteira com a cuba. Saia e espelho saem como peças separadas.',
  campos: [
    campo('largura', 'Largura total', 1620),
    campo('profundidade', 'Profundidade (parte inteira)', 420),
    campo('ladoCurto', 'Comprimento do lado curto', 400, { min: 0 }),
    campo('chanfro', 'Comprimento do chanfro', 200, { min: 0, dica: 'Medido na horizontal. 0 = degrau reto' }),
    campo('profLado', 'Profundidade do lado curto', 210),
    campo('tipoCuba', 'Cuba', 1, {
      opcoes: [
        { valor: 1, rotulo: 'Recorte (cuba de encaixe)' },
        { valor: 2, rotulo: 'Esculpida na pedra' },
      ],
    }),
    campo('cubaLargura', 'Largura da cuba', 500),
    campo('cubaProfundidade', 'Profund. da cuba', 270),
    campo('recuo', 'Recuo frontal', 50, { min: 0, dica: 'Da frente da parte inteira até a cuba' }),
    campo('cubaX', 'Cuba a partir da esq.', 0, { min: 0, dica: '0 = centralizada na parte inteira' }),
    campo('folga', 'Inclinação (esculpida)', 60, { min: 0, dica: 'Só na cuba esculpida. 0 = parede reta' }),
    campo('ralo', 'Ralo Ø (esculpida)', 40, { min: 0, dica: 'Só na cuba esculpida. 0 = sem ralo' }),
    campo('torneira', 'Furo da torneira Ø', 35, { min: 0, dica: 'No centro da cuba, atrás dela. 0 = sem furo' }),
    campo('saia', 'Saia (altura)', 100, { min: 0, dica: 'Peça separada sob a frente da parte inteira. 0 = sem saia' }),
    campo('espelho', 'Espelho (altura)', 100, { min: 0, dica: 'Peça separada no fundo, junto à parede. 0 = sem espelho' }),
  ],
  gerar: (v) => {
    const m = medidasChanfrado(v)
    const contorno = semRepetidos([
      { x: 0, y: m.P - m.profLado },
      { x: m.lado, y: m.P - m.profLado },
      { x: m.xi, y: 0 },
      { x: m.L, y: 0 },
      { x: m.L, y: m.P },
      { x: 0, y: m.P },
    ])
    const itens: ItemGerado[] = [poligono(contorno)]
    if (m.esculpida) {
      const f = limitar(v.folga, 0, Math.min(m.cw, m.cp) / 2 - 5)
      itens.push(...bacia(m.x0, m.recuo, m.cw, m.cp, f))
      if (v.ralo > 0) {
        itens.push(...circuloRef(m.cx, m.recuo + m.cp / 2, limitar(v.ralo, 1, Math.min(m.cw, m.cp) - 2 * f) / 2))
      }
    } else {
      itens.push(retangulo(m.x0, m.recuo, m.cw, m.cp))
    }
    itens.push(...furoTorneira(v, m.cx, m.recuo + m.cp, m.P))

    // Peças separadas, abaixo da planta (cada uma entra na lista de peças)
    let y = 0
    const avulsa = (grupo: string, comprimento: number, altura: number) => {
      y -= VAO_AVULSAS + altura
      itens.push({ ...retangulo(0, y, comprimento, altura, true), grupo })
    }
    const espelho = limitar(v.espelho, 0, 2000)
    const saia = limitar(v.saia, 0, 2000)
    if (espelho > 0) avulsa('espelho', m.L, espelho)
    if (saia > 0) avulsa('saia', m.L - m.xi, saia)
    return itens
  },
}

function perfisChanfrado(v: Valores): Perfis {
  const m = medidasChanfrado(v)
  const e = limitar(v.espessura, 2, 2000)
  const hc = limitar(v.alturaCuba, 1, 2000)
  const sa = limitar(v.saia, 0, 2000)
  const es = limitar(v.espelho, 0, 2000)
  const S = (y: number) => m.P - y
  const sF = S(m.recuo)
  const sB = S(m.recuo + m.cp)

  const frontal = [
    ...retanguloRef(0, 0, m.L, e),
    ...(es > 0 ? retanguloRef(0, e, m.L, es) : []),
    ...(sa > 0 ? retanguloRef(m.xi, -sa, m.L - m.xi, sa) : []),
  ]

  let corte: ItemGerado[]
  if (m.esculpida) {
    corte = perfilBloco(v, sF, sB, v.folga, false).corte
  } else {
    corte = [
      ...(m.recuo > 0 ? retanguloRef(sF, 0, m.recuo, e) : []),
      ...(sB > 0 ? retanguloRef(0, 0, sB, e) : []),
      trilha([
        { x: sF, y: e },
        { x: sF, y: e - hc },
        { x: sB, y: e - hc },
        { x: sB, y: e },
      ]),
      cotaV({ x: 0, y: 0 }, { x: 0, y: e }, AFASTA_COTA),
      cotaV({ x: m.P, y: e - hc }, { x: m.P, y: e }, -AFASTA_COTA),
    ]
  }
  // Saia (sob a frente) e espelho (no fundo, em pé), com a mesma espessura da pedra
  if (sa > 0) {
    corte.push(...retanguloRef(m.P - e, -sa, e, sa), cotaV({ x: m.P, y: -sa }, { x: m.P, y: 0 }, -2.4 * AFASTA_COTA))
  }
  if (es > 0) {
    corte.push(...retanguloRef(0, e, e, es), cotaV({ x: 0, y: e }, { x: 0, y: e + es }, AFASTA_COTA))
  }
  return { frontal, corte }
}

/** Acrescenta à peça as opções de espessura, altura da cuba e das vistas (planta, frontal e corte). */
function comVistas(
  base: PecaCatalogo,
  ext: { espessura: number; alturaCuba: number; rotuloAltura: string; dicaAltura: string; perfis: (v: Valores) => Perfis },
): PecaCatalogo {
  return {
    ...base,
    descricao: `${base.descricao} Pode vir com vista frontal e corte.`,
    campos: [
      ...base.campos,
      campo('espessura', 'Espessura da pedra', ext.espessura, { dica: 'Altura da pedra: usada na vista frontal e no corte' }),
      campo('alturaCuba', ext.rotuloAltura, ext.alturaCuba, { dica: ext.dicaAltura }),
      campo('vistas', 'Desenhar', 2, {
        opcoes: [
          { valor: 1, rotulo: 'Só a planta' },
          { valor: 2, rotulo: 'Planta, frontal e corte' },
        ],
      }),
    ],
    gerar: (v) => {
      const planta = base.gerar(v)
      if (v.vistas !== 2) return planta
      const { frontal, corte } = ext.perfis(v)
      const topo = Math.max(...planta.map((i) => limitesDe(i.e).maxY))
      const caixa = (itens: ItemGerado[]) => {
        const l = itens.map((i) => limitesDe(i.e))
        return { minX: Math.min(...l.map((b) => b.minX)), minY: Math.min(...l.map((b) => b.minY)) }
      }
      const cf = caixa(frontal)
      const cc = caixa(corte)
      // As duas vistas dividem a mesma linha de base (a menor altura entre elas)
      const dy = topo + VAO_VISTAS - Math.min(cf.minY, cc.minY)
      const dxCorte = v.largura + VAO_VISTAS - cc.minX
      const mover = (itens: ItemGerado[], dx: number, y: number): ItemGerado[] =>
        itens.map((i) => ({ ...i, e: transladar(i.e, dx, y) }))
      return [...planta, ...mover(frontal, 0, dy), ...mover(corte, dxCorte, dy)]
    },
  }
}

const lavEmbutirV = comVistas(lavEmbutir, {
  espessura: 20,
  alturaCuba: 150,
  rotuloAltura: 'Altura da cuba',
  dicaAltura: 'Quanto a cuba desce abaixo do tampo',
  perfis: (v) => perfisEncaixe(v, 3),
})
const lavSobreporV = comVistas(lavSobrepor, {
  espessura: 20,
  alturaCuba: 150,
  rotuloAltura: 'Altura da cuba',
  dicaAltura: 'Quanto a cuba desce abaixo do tampo',
  perfis: (v) => perfisEncaixe(v, 15),
})
const lavSemEncaixeV = comVistas(lavSemEncaixe, {
  espessura: 20,
  alturaCuba: 200,
  rotuloAltura: 'Altura da cuba',
  dicaAltura: 'Do topo da bancada até o fundo da cuba',
  perfis: perfisSemiEncaixe,
})
const lavApoioV = comVistas(lavApoio, {
  espessura: 20,
  alturaCuba: 130,
  rotuloAltura: 'Altura da cuba',
  dicaAltura: 'Quanto a cuba sobe acima da bancada',
  perfis: perfisApoio,
})
const lavEsculpidaV = comVistas(lavEsculpida, {
  espessura: 150,
  alturaCuba: 100,
  rotuloAltura: 'Profundidade da bacia',
  dicaAltura: 'Do topo da pedra até o fundo da bacia (menor que a espessura)',
  perfis: perfisEsculpida,
})
const lavChanfradoV = comVistas(lavChanfrado, {
  espessura: 20,
  alturaCuba: 150,
  rotuloAltura: 'Altura da cuba',
  dicaAltura: 'Quanto a cuba desce abaixo do tampo (na esculpida, é a profundidade da bacia: use espessura maior)',
  perfis: perfisChanfrado,
})
const lavParedeV = comVistas(lavParede, {
  espessura: 150,
  alturaCuba: 100,
  rotuloAltura: 'Profundidade da bacia',
  dicaAltura: 'Do topo da pedra até o fundo da bacia (menor que a altura)',
  perfis: perfisParede,
})

// ---------------------------------------------------------------------------
// Nicho de banheiro: moldura de pedra com prateleiras. Frente, corte lateral e peças para o corte.
// ---------------------------------------------------------------------------

const nicho: PecaCatalogo = {
  id: 'nicho',
  nome: 'Nicho de banheiro',
  grupo: 'nichos',
  curto: 'Nicho com prateleiras',
  descricao:
    'Nicho de parede em pedra, com prateleiras. Mostra a frente e o corte, e cada peça (laterais, topo, base e prateleiras) para o corte.',
  campos: [
    campo('largura', 'Largura externa', 465),
    campo('altura', 'Altura externa', 1015),
    campo('espessura', 'Espessura da pedra', 30, { dica: 'Laterais, topo e base (a borda vista na frente)' }),
    campo('profundidade', 'Profundidade do nicho', 100, { dica: 'Do fundo (parede) até a frente' }),
    campo('prateleiras', 'Nº de prateleiras', 2, { min: 0, dica: 'Divididas em espaços iguais. 0 = sem prateleira' }),
    campo('espessuraPrat', 'Espessura da prateleira', 30),
    campo('pecas', 'Peças para o corte', 1, {
      opcoes: [
        { valor: 1, rotulo: 'Desenhar abaixo' },
        { valor: 2, rotulo: 'Não desenhar' },
      ],
    }),
  ],
  gerar: (v) => {
    const Lw = v.largura
    const H = v.altura
    const e = limitar(v.espessura, 1, (Math.min(Lw, H) - 10) / 2)
    const D = limitar(v.profundidade, 1, 2000)
    const Li = Lw - 2 * e
    const Hi = H - 2 * e
    const t = limitar(v.espessuraPrat, 1, Math.max(1, Hi / 2))
    // Cada espaço entre prateleiras precisa de pelo menos 10 mm
    const n = Math.min(Math.round(limitar(v.prateleiras, 0, 20)), Math.max(0, Math.floor((Hi - 10) / (t + 10))))
    const c = (Hi - n * t) / (n + 1) // altura livre de cada espaço
    const zPrat = (i: number) => e + i * c + (i - 1) * t // base da prateleira i (1..n)

    const frente: ItemGerado[] = [
      ...retanguloRef(0, 0, Lw, H),
      ...retanguloRef(e, e, Li, Hi),
      ...Array.from({ length: n }, (_, k) => retanguloRef(e, zPrat(k + 1), Li, t)).flat(),
      // cotas: borda, vão e borda em cima; largura embaixo; altura dos dois lados
      cotaV({ x: 0, y: H }, { x: e, y: H }, AFASTA_COTA),
      cotaV({ x: e, y: H }, { x: Lw - e, y: H }, AFASTA_COTA),
      cotaV({ x: Lw - e, y: H }, { x: Lw, y: H }, AFASTA_COTA),
      cotaV({ x: 0, y: 0 }, { x: Lw, y: 0 }, -AFASTA_COTA),
      cotaV({ x: Lw, y: 0 }, { x: Lw, y: H }, -AFASTA_COTA),
      cotaV({ x: e, y: e }, { x: e, y: H - e }, AFASTA_COTA),
    ]

    // Corte lateral (pelo meio): o fundo (parede) fica à esquerda, voltado para a vista frontal
    const corte: ItemGerado[] = [
      ...retanguloRef(0, 0, D, e),
      ...retanguloRef(0, H - e, D, e),
      ...Array.from({ length: n }, (_, k) => retanguloRef(0, zPrat(k + 1), D, t)).flat(),
      cotaV({ x: 0, y: 0 }, { x: D, y: 0 }, -AFASTA_COTA),
      cotaV({ x: 0, y: 0 }, { x: 0, y: H }, AFASTA_COTA),
      // altura livre de cada espaço
      ...Array.from({ length: n + 1 }, (_, k) => {
        const z0 = e + k * (c + t)
        return cotaV({ x: D, y: z0 }, { x: D, y: z0 + c }, -AFASTA_COTA)
      }),
    ]
    const itens = [...frente, ...corte.map((i) => ({ ...i, e: transladar(i.e, Lw + 3 * VAO_VISTAS, 0) }))]

    // Peças para o corte, uma embaixo da outra (peças iguais somam a quantidade na lista)
    if (v.pecas === 1) {
      let y = 0
      const peca = (chave: string, nome: string, comprimento: number) => {
        y -= VAO_AVULSAS + D
        itens.push({ ...retangulo(0, y, comprimento, D, true), grupo: chave, grupoNome: nome })
      }
      peca('lateral 1', 'lateral', H)
      peca('lateral 2', 'lateral', H)
      peca('topo', 'topo', Li)
      peca('base', 'base', Li)
      for (let k = 1; k <= n; k++) peca(`prateleira ${k}`, 'prateleira', Li)
    }
    // Dados para o 3D: o nicho é montado pelas medidas, a partir do canto da vista frontal
    itens[0] = { ...itens[0], meta: { espessura: e, nicho: { L: Lw, H, e, D, t, n } } }
    return itens
  },
}

/** Maior contorno fechado da peça principal (sem `grupo`): é a peça em si. */
function contornoPrincipal(itens: ItemGerado[]) {
  let melhor: { i: number; b: ReturnType<typeof limitesDe>; area: number } | null = null
  itens.forEach((it, i) => {
    if (it.grupo || it.e.zona) return
    const fechado = it.e.tipo === 'retangulo' || (it.e.tipo === 'polilinha' && it.e.fechada)
    if (!fechado) return
    const b = limitesDe(it.e)
    const area = (b.maxX - b.minX) * (b.maxY - b.minY)
    if (!melhor || area > melhor.area) melhor = { i, b, area }
  })
  return melhor as { i: number; b: ReturnType<typeof limitesDe>; area: number } | null
}

/** Caixa que envolve cuba, ralo e torneira: tudo da peça principal que não é o contorno nem cota. */
function caixaDaCuba(itens: ItemGerado[], idxContorno: number) {
  const l = itens
    .filter((it, i) => i !== idxContorno && !it.grupo && !it.e.zona && it.e.tipo !== 'cota')
    .map((it) => limitesDe(it.e))
  if (l.length === 0) return null
  return {
    minX: Math.min(...l.map((b) => b.minX)),
    minY: Math.min(...l.map((b) => b.minY)),
    maxX: Math.max(...l.map((b) => b.maxX)),
    maxY: Math.max(...l.map((b) => b.maxY)),
  }
}

/** Acrescenta a qualquer peça a marcação da ÁREA MOLHADA (o resto é área seca). */
function comZona(base: PecaCatalogo): PecaCatalogo {
  const padroes: Valores = Object.fromEntries(base.campos.map((c) => [c.id, c.padrao]))
  const amostra = base.gerar(padroes)
  const c0 = contornoPrincipal(amostra)
  const temCuba = !!c0 && caixaDaCuba(amostra, c0.i) !== null
  const modo = (v: Valores) => v.zona ?? 0
  return {
    ...base,
    campos: [
      ...base.campos,
      campo('zona', 'Área molhada', 0, {
        min: 0,
        dica: 'Marca em azul no desenho; o restante da peça é área seca',
        opcoes: [
          { valor: 0, rotulo: 'Não marcar' },
          ...(temCuba ? [{ valor: 1, rotulo: 'Em volta da cuba' }] : []),
          { valor: 2, rotulo: 'Por medidas' },
          { valor: 3, rotulo: 'Toda a peça' },
        ],
      }),
      campo('zonaMargem', 'Folga em volta da cuba', 100, { min: 0, dica: 'Quanto a área molhada passa da cuba', visivel: (v) => modo(v) === 1 }),
      campo('zonaX', 'Molhada: a partir da esq.', 0, { min: 0, visivel: (v) => modo(v) === 2 }),
      campo('zonaY', 'Molhada: a partir da frente', 0, { min: 0, visivel: (v) => modo(v) === 2 }),
      campo('zonaL', 'Molhada: largura', 600, { visivel: (v) => modo(v) === 2 }),
      campo('zonaP', 'Molhada: profundidade', 200, { visivel: (v) => modo(v) === 2 }),
    ],
    gerar: (v) => {
      const itens = base.gerar(v)
      if (!(modo(v) > 0)) return itens
      const c = contornoPrincipal(itens)
      if (!c) return itens
      let r = { ...c.b }
      if (modo(v) === 1) {
        const k = caixaDaCuba(itens, c.i)
        if (!k) return itens
        const m = v.zonaMargem ?? 0
        r = {
          minX: Math.max(c.b.minX, k.minX - m),
          minY: Math.max(c.b.minY, k.minY - m),
          maxX: Math.min(c.b.maxX, k.maxX + m),
          maxY: Math.min(c.b.maxY, k.maxY + m),
        }
      } else if (modo(v) === 2) {
        const x = c.b.minX + limitar(v.zonaX, 0, c.b.maxX - c.b.minX)
        const y = c.b.minY + limitar(v.zonaY, 0, c.b.maxY - c.b.minY)
        r = { minX: x, minY: y, maxX: Math.min(c.b.maxX, x + v.zonaL), maxY: Math.min(c.b.maxY, y + v.zonaP) }
      }
      if (r.maxX - r.minX <= 0 || r.maxY - r.minY <= 0) return itens
      const zona: ItemGerado = {
        e: { id: ID, tipo: 'retangulo', canto1: { x: r.minX, y: r.minY }, canto2: { x: r.maxX, y: r.maxY }, zona: 'molhada' },
      }
      return [...itens, zona]
    },
  }
}

/** Peças sem saia no menu: a bancada chanfrada já tem a própria saia, e o nicho é uma caixa. */
const SEM_SAIA = new Set(['lav-chanfrado', 'nicho'])
/** Peças que não entram no desenho 3D (as vistas e as peças de corte já são o desenho) */
const SEM_3D = new Set(['nicho'])
/** Peças com cuba recortada: o 3D mostra a bacia com a profundidade escolhida */
const COM_BACIA = new Set(['lavatorio', 'lav-embutir', 'lav-sobrepor'])
/** Bacia desenhada só com linhas: o 3D monta a cuba por elas */
const BACIA_POR_LINHAS: Record<string, 'apoio' | 'esculpida' | 'semi'> = { 'lav-semi-encaixe': 'semi', 'lav-apoio': 'apoio', 'lav-esculpida': 'esculpida', 'lav-parede': 'esculpida' }
const ONDE_BORDA = ['ftde', 'f', 'fed', 'ft']

const LADOS_SAIA: { id: string; letra: string; rotulo: string }[] = [
  { id: 'saiaFrente', letra: 'f', rotulo: 'Saia na frente' },
  { id: 'saiaFundo', letra: 't', rotulo: 'Saia no fundo' },
  { id: 'saiaEsq', letra: 'e', rotulo: 'Saia na esquerda' },
  { id: 'saiaDir', letra: 'd', rotulo: 'Saia na direita' },
]

/** Acrescenta a qualquer peça a SAIA (tira de pedra sob a borda) e os dados do desenho 3D. */
function comSaia(base: PecaCatalogo): PecaCatalogo {
  if (SEM_3D.has(base.id)) return base
  const temEsp = base.campos.some((c) => c.id === 'espessura')
  const espDe = (v: Valores) => (temEsp ? v.espessura : v.espPedra) || 20
  const comSaiaMenu = !SEM_SAIA.has(base.id)
  const tem = (v: Valores) => (v.saiaAltura ?? 0) > 0
  const sim = [
    { valor: 0, rotulo: 'Não' },
    { valor: 1, rotulo: 'Sim' },
  ]
  return {
    ...base,
    campos: [
      ...base.campos,
      ...(temEsp ? [] : [campo('espPedra', 'Espessura da pedra', 20, { dica: 'Usada no desenho 3D e na saia' })]),
      ...(base.id === 'lavatorio' ? [campo('cubaProf', 'Profundidade da cuba', 150, { dica: 'Do topo da bancada ao fundo da cuba (3D)' })] : []),
      campo('borda', 'Acabamento da borda', 0, {
        min: 0,
        dica: 'Aparece no desenho 3D',
        opcoes: [
          { valor: 0, rotulo: 'Reto' },
          { valor: 1, rotulo: 'Boleado' },
          { valor: 2, rotulo: 'Chanfro 45°' },
        ],
      }),
      campo('bordaOnde', 'Acabamento: onde', 0, {
        min: 0,
        dica: 'Só o contorno da peça recebe acabamento; a borda do furo da cuba fica reta',
        visivel: (v) => (v.borda ?? 0) > 0,
        opcoes: [
          { valor: 0, rotulo: 'Todas as bordas' },
          { valor: 1, rotulo: 'Só a frente' },
          { valor: 2, rotulo: 'Frente e laterais' },
          { valor: 3, rotulo: 'Frente e fundo' },
        ],
      }),
      ...(comSaiaMenu
        ? [
            campo('saiaAltura', 'Saia: altura', 0, { min: 0, dica: 'Tira de pedra sob a borda. 0 = sem saia' }),
            campo('saiaEsp', 'Saia: espessura', 20, { visivel: tem }),
            ...LADOS_SAIA.map((l) =>
              campo(l.id, l.rotulo, l.id === 'saiaFrente' ? 1 : 0, { min: 0, opcoes: sim, visivel: tem }),
            ),
          ]
        : []),
    ],
    gerar: (v) => {
      const itens = base.gerar(v)
      const c = contornoPrincipal(itens)
      if (!c) return itens
      const lados = comSaiaMenu && tem(v) ? LADOS_SAIA.filter((l) => v[l.id] === 1).map((l) => l.letra).join('') : ''
      const altura = limitar(v.saiaAltura ?? 0, 0, 2000)
      const esp = limitar(v.saiaEsp ?? 20, 1, 500)
      const profCuba = base.id === 'lavatorio' ? v.cubaProf : v.alturaCuba
      const meta: NonNullable<GrupoPeca['tridi']> = {
        espessura: espDe(v),
        ...(COM_BACIA.has(base.id) && profCuba > 0 ? { cubaProf: profCuba } : {}),
        ...(v.borda === 1 || v.borda === 2 ? { borda: v.borda as 1 | 2, bordaLados: ONDE_BORDA[v.bordaOnde ?? 0] ?? 'ftde' } : {}),
        ...(BACIA_POR_LINHAS[base.id] && v.alturaCuba > 0 ? { bacia: { tipo: BACIA_POR_LINHAS[base.id], prof: v.alturaCuba } } : {}),
        ...(lados && altura > 0 ? { saia: { altura, esp, lados } } : {}),
      }
      if (base.id === 'lav-chanfrado') {
        // A saia (sob a frente da parte inteira) e o espelho (no fundo) são peças separadas no 2D, mas fazem parte do 3D
        const e = espDe(v)
        const sa = limitar(v.saia, 0, 2000)
        const es = limitar(v.espelho, 0, 2000)
        delete meta.cubaProf
        delete meta.bacia
        if (v.alturaCuba > 0) {
          if (v.tipoCuba === 2) meta.bacia = { tipo: 'esculpida', prof: v.alturaCuba }
          else meta.cubaProf = v.alturaCuba
        }
        if (sa > 0) meta.saia = { altura: sa, esp: e, lados: 'f' }
        if (es > 0) meta.espelho = { altura: es, esp: e }
        return itens.map((it, i) => (i === c.i ? { ...it, meta } : it))
      }
      if (base.id === 'peitoril' && v.pingadeira > 0) meta.pingadeira = v.pingadeira
      const saida = itens.map((it, i) => (i === c.i ? { ...it, meta } : it))
      if (!lados || altura <= 0) return saida

      // A saia também sai como peça para o corte: uma tira por lado, à direita do desenho
      const caixa = itens.filter((it) => it.e.tipo !== 'cota').map((it) => limitesDe(it.e))
      const maxX = Math.max(...caixa.map((b) => b.maxX))
      const minY = Math.min(...caixa.map((b) => b.minY))
      const larg = c.b.maxX - c.b.minX
      const prof = c.b.maxY - c.b.minY
      const tiras = [...lados].map((l) => ({ nome: LADOS_SAIA.find((x) => x.letra === l)!.rotulo.replace('Saia na ', 'saia ').replace('Saia no ', 'saia '), comp: l === 'f' || l === 't' ? larg : prof }))
      let y = minY
      for (const t of tiras) {
        saida.push({ ...retangulo(maxX + 300, y, t.comp, altura, true), grupo: t.nome, grupoNome: 'saia' })
        y += altura + 100
      }
      return saida
    },
  }
}

export const CATALOGO: PecaCatalogo[] = [
  bancada,
  lavatorio,
  prateleira,
  soleira,
  peitoril,
  bancadaL,
  bancadaU,
  lavEmbutirV,
  lavSobreporV,
  lavSemEncaixeV,
  lavApoioV,
  lavEsculpidaV,
  lavParedeV,
  lavChanfradoV,
  nicho,
]
  .map(comZona)
  .map(comSaia)

export const GRUPOS_CATALOGO: { id: GrupoCatalogo; titulo: string }[] = [
  { id: 'pecas', titulo: 'Peças' },
  { id: 'lavatorios', titulo: 'Lavatórios (tipos de cuba)' },
  { id: 'nichos', titulo: 'Nichos' },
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
