import type { Ponto } from '../types'
import { angulo } from '../engine/geometry'
import { tEspelhar, tGirar, tMover, type Transf } from '../engine/transformar'
import { pontoPorComprimento } from './ferramentas'
import type { FerramentaId } from './ferramentas'

/** Ângulo digitado em graus (aceita vírgula). */
export function anguloDigitado(medida: string): number | null {
  const n = parseFloat(medida.replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

/**
 * A transformação que o comando de edição faria agora, com o que já foi clicado (`rascunho`),
 * o ponto atual do mouse e o que foi digitado. Serve tanto para a prévia quanto para aplicar.
 */
export function transformacaoAtual(id: FerramentaId, rascunho: Ponto[], atual: Ponto | null, medida: string): Transf | null {
  if (!atual || rascunho.length === 0) return null
  if (id === 'mover') {
    const base = rascunho[0]
    const destino = medida ? pontoPorComprimento(base, atual, medida) ?? atual : atual
    return tMover(destino.x - base.x, destino.y - base.y)
  }
  if (id === 'girar') {
    const c = rascunho[0]
    const digitado = medida ? anguloDigitado(medida) : null
    if (digitado !== null) return tGirar(c, digitado)
    if (rascunho.length >= 2) {
      const ref = rascunho[1]
      return tGirar(c, angulo(c, atual) - angulo(c, ref))
    }
    return null
  }
  if (id === 'espelhar') return tEspelhar(rascunho[0], atual)
  return null
}
