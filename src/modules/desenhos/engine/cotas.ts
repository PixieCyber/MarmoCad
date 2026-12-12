import type { Cota, Ponto } from '../types'
import { distancia } from './geometry'

/**
 * Fator de anotação: tamanho do texto e das setas das cotas.
 * Segue a escala do desenho (texto de 3,5 mm no papel) mas nunca fica
 * menor que ~11 px na tela, para continuar legível com pouco zoom.
 */
export function fatorAnotacao(escala: number, zoom: number): number {
  return Math.max(escala, 3.2 / zoom)
}

export function valorCota(c: Cota): number {
  return distancia(c.p1, c.p2)
}

export type GeometriaCota = {
  ext1: [Ponto, Ponto]
  ext2: [Ponto, Ponto]
  linha: [Ponto, Ponto]
  seta1: [Ponto, Ponto, Ponto]
  seta2: [Ponto, Ponto, Ponto]
  texto: { centro: Ponto; angulo: number; altura: number }
}

/** Calcula todas as peças de uma cota em coordenadas do mundo (mm). k = fator de anotação. */
export function geometriaCota(c: Cota, k: number): GeometriaCota {
  const len = distancia(c.p1, c.p2)
  const u = len < 1e-9 ? { x: 1, y: 0 } : { x: (c.p2.x - c.p1.x) / len, y: (c.p2.y - c.p1.y) / len }
  const n = { x: -u.y, y: u.x }
  const s = c.offset >= 0 ? 1 : -1

  const a = { x: c.p1.x + n.x * c.offset, y: c.p1.y + n.y * c.offset }
  const b = { x: c.p2.x + n.x * c.offset, y: c.p2.y + n.y * c.offset }

  const folga = 1 * k // espaço entre o objeto e a linha de extensão
  const passa = 2 * k // quanto a extensão passa da linha de cota
  const mais = (p: Ponto, v: Ponto, t: number): Ponto => ({ x: p.x + v.x * t, y: p.y + v.y * t })

  const L = 2.5 * k // comprimento da seta
  const W = 0.4 * k // meia largura da seta

  return {
    ext1: [mais(c.p1, n, s * folga), mais(a, n, s * passa)],
    ext2: [mais(c.p2, n, s * folga), mais(b, n, s * passa)],
    linha: [a, b],
    seta1: [a, mais(mais(a, u, L), n, W), mais(mais(a, u, L), n, -W)],
    seta2: [b, mais(mais(b, u, -L), n, W), mais(mais(b, u, -L), n, -W)],
    texto: {
      centro: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      angulo: (Math.atan2(u.y, u.x) * 180) / Math.PI,
      altura: 3.5 * k,
    },
  }
}

/** Segmentos "de verdade" da cota (para seleção): extensões e linha de cota, sem as sobras. */
export function segmentosDaCota(c: Cota): [Ponto, Ponto][] {
  const len = distancia(c.p1, c.p2)
  const u = len < 1e-9 ? { x: 1, y: 0 } : { x: (c.p2.x - c.p1.x) / len, y: (c.p2.y - c.p1.y) / len }
  const n = { x: -u.y, y: u.x }
  const a = { x: c.p1.x + n.x * c.offset, y: c.p1.y + n.y * c.offset }
  const b = { x: c.p2.x + n.x * c.offset, y: c.p2.y + n.y * c.offset }
  return [[c.p1, a], [a, b], [b, c.p2]]
}

/** Distância assinada de `ponto` até a reta p1→p2 (positivo = lado esquerdo). */
export function offsetParaPonto(p1: Ponto, p2: Ponto, ponto: Ponto): number {
  const len = distancia(p1, p2)
  if (len < 1e-9) return 0
  const nx = -(p2.y - p1.y) / len
  const ny = (p2.x - p1.x) / len
  return (ponto.x - p1.x) * nx + (ponto.y - p1.y) * ny
}
