import type { Entidade, Ponto } from '../types'
import { angulo, distancia, fmt } from '../engine/geometry'
import { arcoDe3Pontos, varredura } from '../engine/arco'
import { offsetParaPonto } from '../engine/cotas'

export type FerramentaId =
  | 'selecionar'
  | 'mao'
  | 'linha'
  | 'polilinha'
  | 'retangulo'
  | 'circulo'
  | 'arco'
  | 'cota'
  | 'texto'
  | 'mover'
  | 'girar'
  | 'espelhar'
  | 'deslocar'
  | 'aparar'
  | 'arredondar'

/** Ferramentas que precisam de vários cliques (polilinha, arco, cota). */
export type Multi = {
  /** true = número de pontos livre (polilinha), termina com Enter */
  aberto: boolean
  /** Quantos cliques concluem a entidade (ignorado se aberto) */
  total: number
  /** Entidade mostrada como prévia, com os pontos já fixados + o ponto atual */
  previa: (pontos: Ponto[], atual: Ponto) => Entidade | null
  /** Entidade final, no último clique */
  finalizar: (pontos: Ponto[], ultimo: Ponto) => Entidade | null
  /** Transforma o que foi digitado em um ponto */
  aplicarMedida?: (pontos: Ponto[], ref: Ponto, texto: string) => Ponto | null
  /** Texto da medida mostrada junto ao mouse */
  rotulo: (pontos: Ponto[], atual: Ponto) => string
}

export type Ferramenta = {
  id: FerramentaId
  rotulo: string
  atalho: string
  /** false = ferramenta que não desenha (ex.: mão) */
  desenha: boolean
  /** true = depois de criar, o ponto final vira o inicial (ex.: linha) */
  encadeia: boolean
  /** Dica do rodapé. passo = quantos pontos já foram fixados */
  dica: (passo: number) => string
  /** Cria a entidade a partir do 1º ponto e do ponto final (ferramentas de 2 pontos) */
  criar: (a: Ponto, b: Ponto) => Entidade | null
  /** Calcula o ponto final a partir do que foi digitado (ex.: "500" ou "500x300") */
  aplicarMedida: (a: Ponto, ref: Ponto, texto: string) => Ponto | null
  /** Texto da medida mostrada junto ao mouse */
  rotuloMedida: (a: Ponto, b: Ponto) => string
  multi?: Multi
  /** Comando de edição (mover, girar, espelhar, deslocar, aparar, arredondar): a lógica fica no store */
  edicao?: boolean
  /** O comando aceita números digitados mesmo antes do primeiro clique (distância, raio) */
  digita?: boolean
  /** Precisa de objetos selecionados (se não há, o clique escolhe um) */
  usaSelecao?: boolean
}

const MIN = 0.01

/** Lê o que foi digitado: números separados por "x" ou ";", vírgula ou ponto como decimal. "d" marca diâmetro. */
export function lerNumeros(texto: string): { numeros: number[]; diametro: boolean } {
  const diametro = /d/i.test(texto)
  const numeros = texto
    .replace(/d/gi, '')
    .split(/[x;]/i)
    .map((t) => parseFloat(t.trim().replace(',', '.')))
    .filter((n) => Number.isFinite(n))
  return { numeros, diametro }
}

/** Vetor unitário de a para ref (ou horizontal, se forem o mesmo ponto). */
function direcao(a: Ponto, ref: Ponto): Ponto {
  const d = distancia(a, ref)
  return d < 1e-9 ? { x: 1, y: 0 } : { x: (ref.x - a.x) / d, y: (ref.y - a.y) / d }
}

const nova = () => crypto.randomUUID()

/** Ferramentas de vários cliques não usam os campos de 2 pontos. */
const semDoisPontos = {
  encadeia: false,
  criar: () => null,
  aplicarMedida: () => null,
  rotuloMedida: () => '',
}

/** Comprimento digitado na direção do mouse (ou "dx x dy"), a partir de `a`. */
export function pontoPorComprimento(a: Ponto, ref: Ponto, texto: string): Ponto | null {
  const { numeros } = lerNumeros(texto)
  if (numeros.length >= 2) return { x: a.x + numeros[0], y: a.y + numeros[1] }
  if (numeros.length === 1) {
    const d = direcao(a, ref)
    return { x: a.x + d.x * numeros[0], y: a.y + d.y * numeros[0] }
  }
  return null
}

const selecionar: Ferramenta = {
  ...semDoisPontos,
  id: 'selecionar',
  rotulo: 'Selecionar',
  atalho: 'S',
  desenha: false,
  dica: () =>
    'Clique para selecionar, arraste o objeto para mover ou arraste no vazio para selecionar com caixa (Shift soma). Delete apaga.',
}

const mao: Ferramenta = {
  ...semDoisPontos,
  id: 'mao',
  rotulo: 'Mover vista',
  atalho: 'M',
  desenha: false,
  dica: () => 'Arraste para mover a vista. A roda do mouse dá zoom.',
}

const linha: Ferramenta = {
  id: 'linha',
  rotulo: 'Linha',
  atalho: 'L',
  desenha: true,
  encadeia: true,
  dica: (passo) =>
    passo > 0
      ? 'Clique no ponto final ou digite o comprimento e Enter (ex.: 800 ou 800x300). Esc termina.'
      : 'Clique no ponto inicial da linha.',
  criar: (a, b) =>
    distancia(a, b) < MIN ? null : { id: nova(), tipo: 'linha', inicio: a, fim: b },
  aplicarMedida: pontoPorComprimento,
  rotuloMedida: (a, b) => `${fmt(distancia(a, b))} mm · ${fmt(angulo(a, b))}°`,
}

const polilinha: Ferramenta = {
  ...semDoisPontos,
  id: 'polilinha',
  rotulo: 'Polilinha',
  atalho: 'P',
  desenha: true,
  dica: (passo) =>
    passo > 0
      ? 'Clique nos próximos pontos ou digite o comprimento. Enter termina, C fecha, Esc cancela.'
      : 'Clique no primeiro ponto da polilinha.',
  multi: {
    aberto: true,
    total: 0,
    previa: (pontos, atual) =>
      pontos.length === 0
        ? null
        : { id: 'previa', tipo: 'polilinha', pontos: [...pontos, atual], fechada: false },
    finalizar: (pontos) =>
      pontos.length < 2 ? null : { id: nova(), tipo: 'polilinha', pontos, fechada: false },
    aplicarMedida: (pontos, ref, texto) =>
      pontos.length ? pontoPorComprimento(pontos[pontos.length - 1], ref, texto) : null,
    rotulo: (pontos, atual) => {
      const ultimo = pontos[pontos.length - 1]
      return ultimo ? `${fmt(distancia(ultimo, atual))} mm · ${fmt(angulo(ultimo, atual))}°` : ''
    },
  },
}

const retangulo: Ferramenta = {
  id: 'retangulo',
  rotulo: 'Retângulo',
  atalho: 'R',
  desenha: true,
  encadeia: false,
  dica: (passo) =>
    passo > 0
      ? 'Clique no canto oposto ou digite largura x altura e Enter (ex.: 2000x600).'
      : 'Clique no primeiro canto do retângulo.',
  criar: (a, b) =>
    Math.abs(b.x - a.x) < MIN || Math.abs(b.y - a.y) < MIN
      ? null
      : { id: nova(), tipo: 'retangulo', canto1: a, canto2: b },
  aplicarMedida: (a, ref, texto) => {
    const { numeros } = lerNumeros(texto)
    if (numeros.length === 0) return null
    const [n0, n1 = numeros[0]] = numeros
    const sx = n0 < 0 ? -1 : ref.x < a.x ? -1 : 1
    const sy = n1 < 0 ? -1 : ref.y < a.y ? -1 : 1
    return { x: a.x + sx * Math.abs(n0), y: a.y + sy * Math.abs(n1) }
  },
  rotuloMedida: (a, b) => `${fmt(Math.abs(b.x - a.x))} × ${fmt(Math.abs(b.y - a.y))} mm`,
}

const circulo: Ferramenta = {
  id: 'circulo',
  rotulo: 'Círculo',
  atalho: 'C',
  desenha: true,
  encadeia: false,
  dica: (passo) =>
    passo > 0
      ? 'Clique para definir o raio ou digite o raio e Enter (d300 = diâmetro de 300).'
      : 'Clique no centro do círculo.',
  criar: (a, b) =>
    distancia(a, b) < MIN ? null : { id: nova(), tipo: 'circulo', centro: a, raio: distancia(a, b) },
  aplicarMedida: (a, ref, texto) => {
    const { numeros, diametro } = lerNumeros(texto)
    if (numeros.length === 0) return null
    const raio = Math.abs(diametro ? numeros[0] / 2 : numeros[0])
    const d = direcao(a, ref)
    return { x: a.x + d.x * raio, y: a.y + d.y * raio }
  },
  rotuloMedida: (a, b) => {
    const r = distancia(a, b)
    return `R ${fmt(r)} · Ø ${fmt(r * 2)} mm`
  },
}

const arco: Ferramenta = {
  ...semDoisPontos,
  id: 'arco',
  rotulo: 'Arco',
  atalho: 'A',
  desenha: true,
  dica: (passo) =>
    passo === 0
      ? 'Clique no ponto inicial do arco.'
      : passo === 1
        ? 'Clique num ponto qualquer sobre o arco.'
        : 'Clique no ponto final do arco.',
  multi: {
    aberto: false,
    total: 3,
    previa: (pontos, atual) => {
      if (pontos.length === 1)
        return { id: 'previa', tipo: 'linha', inicio: pontos[0], fim: atual }
      if (pontos.length === 2) {
        const a = arcoDe3Pontos(pontos[0], pontos[1], atual)
        if (a) return { ...a, id: 'previa' }
        return { id: 'previa', tipo: 'linha', inicio: pontos[0], fim: atual }
      }
      return null
    },
    finalizar: (pontos, ultimo) =>
      pontos.length === 2 ? arcoDe3Pontos(pontos[0], pontos[1], ultimo) : null,
    rotulo: (pontos, atual) => {
      if (pontos.length === 2) {
        const a = arcoDe3Pontos(pontos[0], pontos[1], atual)
        if (a) return `R ${fmt(a.raio)} mm · ${fmt(varredura(a))}°`
      }
      return pontos.length ? `${fmt(distancia(pontos[0], atual))} mm` : ''
    },
  },
}

const cota: Ferramenta = {
  ...semDoisPontos,
  id: 'cota',
  rotulo: 'Cota',
  atalho: 'D',
  desenha: true,
  dica: (passo) =>
    passo === 0
      ? 'Clique no 1º ponto a medir.'
      : passo === 1
        ? 'Clique no 2º ponto a medir. ORTO trava na horizontal ou vertical.'
        : 'Clique onde a cota fica ou digite a distância e Enter.',
  multi: {
    aberto: false,
    total: 3,
    previa: (pontos, atual) => {
      if (pontos.length === 1)
        return { id: 'previa', tipo: 'linha', inicio: pontos[0], fim: atual }
      if (pontos.length === 2)
        return {
          id: 'previa',
          tipo: 'cota',
          p1: pontos[0],
          p2: pontos[1],
          offset: offsetParaPonto(pontos[0], pontos[1], atual),
        }
      return null
    },
    finalizar: (pontos, ultimo) =>
      pontos.length === 2 && distancia(pontos[0], pontos[1]) >= MIN
        ? {
            id: nova(),
            tipo: 'cota',
            p1: pontos[0],
            p2: pontos[1],
            offset: offsetParaPonto(pontos[0], pontos[1], ultimo),
          }
        : null,
    // Digitar um número define a distância da linha de cota (do lado onde o mouse está)
    aplicarMedida: (pontos, ref, texto) => {
      if (pontos.length !== 2) return null
      const { numeros } = lerNumeros(texto)
      if (numeros.length === 0) return null
      const [p1, p2] = pontos
      const len = distancia(p1, p2)
      if (len < MIN) return null
      const lado = offsetParaPonto(p1, p2, ref) < 0 ? -1 : 1
      const d = Math.abs(numeros[0]) * lado
      const nx = -(p2.y - p1.y) / len
      const ny = (p2.x - p1.x) / len
      return { x: p1.x + nx * d, y: p1.y + ny * d }
    },
    rotulo: (pontos, atual) => {
      if (pontos.length === 1) return `${fmt(distancia(pontos[0], atual))} mm`
      if (pontos.length === 2) return `${fmt(distancia(pontos[0], pontos[1]))} mm`
      return ''
    },
  },
}

const edicaoBase = { ...semDoisPontos, desenha: true, edicao: true }

const texto: Ferramenta = {
  ...edicaoBase,
  id: 'texto',
  rotulo: 'Texto',
  atalho: 'X',
  dica: () => 'Clique onde o texto começa, digite e aperte Enter. Esc cancela.',
}

const mover: Ferramenta = {
  ...edicaoBase,
  id: 'mover',
  rotulo: 'Mover com ponto-base',
  atalho: 'B',
  usaSelecao: true,
  dica: (passo) =>
    passo === 0
      ? 'Clique no ponto-base (de onde pegar). Sem nada selecionado, o clique escolhe o objeto.'
      : 'Clique onde o ponto-base vai ficar, ou digite a distância (ex.: 500 ou 500x200) e Enter.',
}

const girar: Ferramenta = {
  ...edicaoBase,
  id: 'girar',
  rotulo: 'Girar',
  atalho: 'G',
  usaSelecao: true,
  dica: (passo) =>
    passo === 0
      ? 'Clique no centro do giro. Sem nada selecionado, o clique escolhe o objeto.'
      : passo === 1
        ? 'Digite o ângulo em graus e Enter (ex.: 90 ou -45), ou clique para marcar a direção de referência.'
        : 'Clique na nova direção (ou digite o ângulo e Enter).',
}

const espelhar: Ferramenta = {
  ...edicaoBase,
  id: 'espelhar',
  rotulo: 'Espelhar (cria cópia)',
  atalho: 'E',
  usaSelecao: true,
  dica: (passo) =>
    passo === 0
      ? 'Clique no 1º ponto do eixo do espelho. Sem nada selecionado, o clique escolhe o objeto.'
      : 'Clique no 2º ponto do eixo. O espelhado é uma cópia; apague o original se não quiser.',
}

const deslocar: Ferramenta = {
  ...edicaoBase,
  id: 'deslocar',
  rotulo: 'Deslocar (paralela)',
  atalho: 'O',
  digita: true,
  dica: (passo) =>
    passo === 0
      ? 'Digite a distância e Enter (ou deixe vazio) e clique no objeto a copiar.'
      : 'Clique do lado onde a cópia fica (com distância digitada) ou no ponto por onde ela passa.',
}

const aparar: Ferramenta = {
  ...edicaoBase,
  id: 'aparar',
  rotulo: 'Aparar',
  atalho: 'T',
  dica: () => 'Clique no trecho que sobra a mais: ele é cortado até o cruzamento mais próximo. Retângulo e polilinha viram linhas.',
}

const arredondar: Ferramenta = {
  ...edicaoBase,
  id: 'arredondar',
  rotulo: 'Arredondar canto',
  atalho: 'F',
  digita: true,
  dica: (passo) =>
    passo === 0
      ? 'Digite o raio e Enter, depois clique perto do canto de um retângulo/polígono, ou na 1ª de duas linhas.'
      : 'Clique na 2ª linha. O raio 0 só encontra as duas no canto.',
}

export const FERRAMENTAS: Record<FerramentaId, Ferramenta> = {
  texto,
  mover,
  girar,
  espelhar,
  deslocar,
  aparar,
  arredondar,
  selecionar,
  mao,
  linha,
  polilinha,
  retangulo,
  circulo,
  arco,
  cota,
}
export const LISTA_FERRAMENTAS: Ferramenta[] = [
  selecionar,
  linha,
  polilinha,
  retangulo,
  circulo,
  arco,
  cota,
  texto,
  mover,
  girar,
  espelhar,
  deslocar,
  aparar,
  arredondar,
  mao,
]
