// Modelo de dados do MarmoCAD.
// Regra: todas as coordenadas e medidas ficam em MILÍMETROS (nunca pixels).
// O eixo Y do desenho cresce para CIMA, como no CAD.

export type Ponto = { x: number; y: number }

/** Peça pronta (catálogo) a que o objeto pertence: serve para agrupar e listar as peças. */
export type GrupoPeca = {
  id: string
  nome: string
  /** Itens deixados "a critério do marmorista" nesta peça */
  criterio?: string[]
  /** Dados para o desenho 3D (só a peça principal do catálogo): espessura da pedra e saia */
  tridi?: {
    espessura: number
    saia?: { altura: number; esp: number; lados: string }
    /** Profundidade da cuba a partir do topo (mm), para mostrar a bacia no 3D */
    cubaProf?: number
    /** Acabamento da borda: 0 reto, 1 boleado, 2 chanfro */
    borda?: 0 | 1 | 2
    /** Em quais lados da peça: letras f (frente), t (fundo), e (esquerda), d (direita) */
    bordaLados?: string
    /** Bacia desenhada por linhas: de apoio (sobe acima da pedra) ou esculpida na pedra */
    bacia?: { tipo: 'apoio' | 'esculpida' | 'semi'; prof: number }
    /** Nicho: medidas externas, espessuras e número de prateleiras (monta as peças em 3D) */
    /** Pingadeira: distância (mm) da borda da frente até o friso na face de baixo */
    pingadeira?: number
    /** Espelho: peça em pé no fundo da bancada, sobre o tampo */
    espelho?: { altura: number; esp: number }
    nicho?: { L: number; H: number; e: number; D: number; t: number; n: number }
  }
}

/** `zona`: o objeto marca a ÁREA MOLHADA da peça (retângulo ou polígono). O resto da peça é área seca. */
type Base = {
  id: string
  peca?: GrupoPeca
  zona?: 'molhada'
  /** Linha ou arco que desenha a boca (ou o fundo) de uma cuba, para o 3D montar a bacia */
  cuba?: 'boca' | 'fundo'
  /** Desenho livre em 3D: altura da extrusão (mm) e elevação da base (mm). Sem altura, as formas fechadas valem 20 mm. */
  altura3d?: number
  elev3d?: number
}

export type Linha = Base & {
  tipo: 'linha'
  inicio: Ponto
  fim: Ponto
}

export type Retangulo = Base & {
  tipo: 'retangulo'
  canto1: Ponto
  canto2: Ponto
}

export type Circulo = Base & {
  tipo: 'circulo'
  centro: Ponto
  raio: number
}

export type Polilinha = Base & {
  tipo: 'polilinha'
  pontos: Ponto[]
  fechada: boolean
}

/** Arco de círculo: vai de anguloInicio a anguloFim no sentido anti-horário (graus). */
export type Arco = Base & {
  tipo: 'arco'
  centro: Ponto
  raio: number
  anguloInicio: number
  anguloFim: number
}

/**
 * Cota linear alinhada: mede a distância entre p1 e p2.
 * `offset` é a distância (mm) da linha de cota até a medida; positivo = lado esquerdo de p1→p2.
 */
export type Cota = Base & {
  tipo: 'cota'
  p1: Ponto
  p2: Ponto
  offset: number
}

/**
 * Texto de anotação (título de vista, observação). `pos` é o canto inferior esquerdo da linha de base;
 * `altura` é a altura das letras em mm do desenho (3,5 mm no papel = 3,5 × escala).
 */
export type Texto = Base & {
  tipo: 'texto'
  pos: Ponto
  texto: string
  altura: number
  /** Giro em graus, anti-horário */
  angulo?: number
}

export type Entidade = Linha | Retangulo | Circulo | Polilinha | Arco | Cota | Texto

export type Folha = 'nenhuma' | 'A4' | 'A3'

export type Desenho = {
  id: string
  nome: string
  marmoraria: string
  /** Nome do cliente (digitado). `clienteId` guarda o cliente do cadastro, quando escolhido de lá. */
  cliente: string
  clienteId: string
  /** Orçamento do cadastro da marmoraria ao qual o desenho está ligado (vazio se for digitado à mão) */
  orcamentoId: string
  pedido: string
  material: string
  observacoes: string
  /** Escala de impressão: 10 significa 1:10 */
  escala: number
  /** Moldura da folha de impressão mostrada na tela (paisagem) */
  folha: Folha
  entidades: Entidade[]
}

export function novoDesenho(): Desenho {
  return {
    id: crypto.randomUUID(),
    nome: 'Novo desenho',
    marmoraria: '',
    cliente: '',
    clienteId: '',
    orcamentoId: '',
    pedido: '',
    material: '',
    observacoes: '',
    escala: 10,
    folha: 'nenhuma',
    entidades: [],
  }
}
