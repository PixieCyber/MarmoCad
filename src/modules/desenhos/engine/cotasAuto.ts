import type { Cota, Entidade, Ponto } from '../types'
import { areaComSinal } from './geometry'

/**
 * Cotas automáticas dos objetos: linha, retângulo (largura e altura), polilinha
 * (uma cota por trecho, do lado de fora) e círculo (diâmetro).
 * `escala` define a distância das cotas: 10 mm no papel.
 */
export function cotasAutomaticas(entidades: Entidade[], escala: number): Cota[] {
  const dist = 10 * escala
  const nova = (p1: Ponto, p2: Ponto, offset: number): Cota => ({
    id: crypto.randomUUID(),
    tipo: 'cota',
    p1,
    p2,
    offset,
  })
  const out: Cota[] = []

  for (const e of entidades) {
    if (e.tipo === 'linha') {
      out.push(nova(e.inicio, e.fim, -dist))
    } else if (e.tipo === 'retangulo') {
      const x1 = Math.min(e.canto1.x, e.canto2.x)
      const x2 = Math.max(e.canto1.x, e.canto2.x)
      const y1 = Math.min(e.canto1.y, e.canto2.y)
      const y2 = Math.max(e.canto1.y, e.canto2.y)
      out.push(nova({ x: x1, y: y1 }, { x: x2, y: y1 }, -dist))
      out.push(nova({ x: x2, y: y1 }, { x: x2, y: y2 }, -dist))
    } else if (e.tipo === 'polilinha') {
      // Do lado de fora: em polígonos anti-horários o lado de fora é a direita (offset negativo)
      const fora = e.fechada && areaComSinal(e.pontos) < 0 ? dist : -dist
      const n = e.pontos.length
      const total = e.fechada ? n : n - 1
      for (let i = 0; i < total; i++) out.push(nova(e.pontos[i], e.pontos[(i + 1) % n], fora))
    } else if (e.tipo === 'circulo') {
      out.push(
        nova({ x: e.centro.x - e.raio, y: e.centro.y }, { x: e.centro.x + e.raio, y: e.centro.y }, -(e.raio + dist)),
      )
    }
  }
  return out
}
