import type { Entidade, Ponto } from '../types'
import { angulo, distancia, fmt } from '../engine/geometry'

export type FerramentaId = 'selecionar' | 'mao' | 'linha' | 'retangulo' | 'circulo'

export type Ferramenta = {
  id: FerramentaId
  rotulo: string
  atalho: string
  /** false = ferramenta que não desenha (ex.: mão) */
  desenha: boolean
  /** true = depois de criar, o ponto final vira o inicial (ex.: linha) */
  encadeia: boolean
  dica: (iniciou: boolean) => string
  /** Cria a entidade a partir do 1º ponto e do ponto final */
  criar: (a: Ponto, b: Ponto) => Entidade | null
  /** Calcula o ponto final a partir do que foi digitado (ex.: "500" ou "500x300") */
  aplicarMedida: (a: Ponto, ref: Ponto, texto: string) => Ponto | null
  /** Texto da medida mostrada junto ao mouse */
  rotuloMedida: (a: Ponto, b: Ponto) => string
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

const mao: Ferramenta = {
  id: 'mao',
  rotulo: 'Mover vista',
  atalho: 'M',
  desenha: false,
  encadeia: false,
  dica: () => 'Arraste para mover a vista. A roda do mouse dá zoom.',
  criar: () => null,
  aplicarMedida: () => null,
  rotuloMedida: () => '',
}

const selecionar: Ferramenta = {
  id: 'selecionar',
  rotulo: 'Selecionar',
  atalho: 'S',
  desenha: false,
  encadeia: false,
  dica: () =>
    'Clique para selecionar, arraste o objeto para mover ou arraste no vazio para selecionar com caixa (Shift soma). Delete apaga.',
  criar: () => null,
  aplicarMedida: () => null,
  rotuloMedida: () => '',
}

const linha: Ferramenta = {
  id: 'linha',
  rotulo: 'Linha',
  atalho: 'L',
  desenha: true,
  encadeia: true,
  dica: (iniciou) =>
    iniciou
      ? 'Clique no ponto final ou digite o comprimento e Enter (ex.: 800 ou 800x300). Esc termina.'
      : 'Clique no ponto inicial da linha.',
  criar: (a, b) =>
    distancia(a, b) < MIN ? null : { id: nova(), tipo: 'linha', inicio: a, fim: b },
  aplicarMedida: (a, ref, texto) => {
    const { numeros } = lerNumeros(texto)
    if (numeros.length >= 2) return { x: a.x + numeros[0], y: a.y + numeros[1] }
    if (numeros.length === 1) {
      const d = direcao(a, ref)
      return { x: a.x + d.x * numeros[0], y: a.y + d.y * numeros[0] }
    }
    return null
  },
  rotuloMedida: (a, b) => `${fmt(distancia(a, b))} mm · ${fmt(angulo(a, b))}°`,
}

const retangulo: Ferramenta = {
  id: 'retangulo',
  rotulo: 'Retângulo',
  atalho: 'R',
  desenha: true,
  encadeia: false,
  dica: (iniciou) =>
    iniciou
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
  dica: (iniciou) =>
    iniciou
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

export const FERRAMENTAS: Record<FerramentaId, Ferramenta> = {
  selecionar,
  mao,
  linha,
  retangulo,
  circulo,
}
export const LISTA_FERRAMENTAS: Ferramenta[] = [selecionar, linha, retangulo, circulo, mao]
