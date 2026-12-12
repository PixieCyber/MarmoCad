import type { Entidade, Ponto } from '../types'
import {
  distPontoSegmento,
  distancia,
  segmentoTocaCaixa,
  type Caixa,
} from './geometry'

function cantos(e: Extract<Entidade, { tipo: 'retangulo' }>): [Ponto, Ponto, Ponto, Ponto] {
  return [
    e.canto1,
    { x: e.canto2.x, y: e.canto1.y },
    e.canto2,
    { x: e.canto1.x, y: e.canto2.y },
  ]
}

export function limitesDe(e: Entidade): Caixa {
  if (e.tipo === 'linha') {
    return {
      minX: Math.min(e.inicio.x, e.fim.x),
      minY: Math.min(e.inicio.y, e.fim.y),
      maxX: Math.max(e.inicio.x, e.fim.x),
      maxY: Math.max(e.inicio.y, e.fim.y),
    }
  }
  if (e.tipo === 'retangulo') {
    return {
      minX: Math.min(e.canto1.x, e.canto2.x),
      minY: Math.min(e.canto1.y, e.canto2.y),
      maxX: Math.max(e.canto1.x, e.canto2.x),
      maxY: Math.max(e.canto1.y, e.canto2.y),
    }
  }
  return {
    minX: e.centro.x - e.raio,
    minY: e.centro.y - e.raio,
    maxX: e.centro.x + e.raio,
    maxY: e.centro.y + e.raio,
  }
}

/** Distância (mm) do ponto até o contorno do objeto. */
export function distanciaAoObjeto(p: Ponto, e: Entidade): number {
  if (e.tipo === 'linha') return distPontoSegmento(p, e.inicio, e.fim)
  if (e.tipo === 'circulo') return Math.abs(distancia(p, e.centro) - e.raio)
  const c = cantos(e)
  return Math.min(
    distPontoSegmento(p, c[0], c[1]),
    distPontoSegmento(p, c[1], c[2]),
    distPontoSegmento(p, c[2], c[3]),
    distPontoSegmento(p, c[3], c[0]),
  )
}

/** Devolve o id do objeto sob o ponto (o mais "de cima" vence), ou null. */
export function entidadeNoPonto(p: Ponto, lista: Entidade[], tolMm: number): string | null {
  let melhor: string | null = null
  let menor = tolMm
  for (let i = lista.length - 1; i >= 0; i--) {
    const d = distanciaAoObjeto(p, lista[i])
    if (d <= menor) {
      menor = d
      melhor = lista[i].id
    }
  }
  return melhor
}

/** Seleção por janela (esquerda → direita): o objeto precisa estar inteiro dentro da caixa. */
export function dentroDaCaixa(e: Entidade, c: Caixa): boolean {
  const l = limitesDe(e)
  return l.minX >= c.minX && l.maxX <= c.maxX && l.minY >= c.minY && l.maxY <= c.maxY
}

/** Seleção por cruzamento (direita → esquerda): basta o contorno encostar na caixa. */
export function tocaCaixa(e: Entidade, c: Caixa): boolean {
  if (e.tipo === 'linha') return segmentoTocaCaixa(e.inicio, e.fim, c)
  if (e.tipo === 'retangulo') {
    const q = cantos(e)
    return (
      segmentoTocaCaixa(q[0], q[1], c) ||
      segmentoTocaCaixa(q[1], q[2], c) ||
      segmentoTocaCaixa(q[2], q[3], c) ||
      segmentoTocaCaixa(q[3], q[0], c)
    )
  }
  // Círculo: o contorno toca a caixa se o raio está entre a menor e a maior distância do centro à caixa
  const dx = Math.max(c.minX - e.centro.x, 0, e.centro.x - c.maxX)
  const dy = Math.max(c.minY - e.centro.y, 0, e.centro.y - c.maxY)
  const perto = Math.hypot(dx, dy)
  const longe = Math.max(
    ...[
      { x: c.minX, y: c.minY },
      { x: c.maxX, y: c.minY },
      { x: c.maxX, y: c.maxY },
      { x: c.minX, y: c.maxY },
    ].map((q) => distancia(q, e.centro)),
  )
  return perto <= e.raio && e.raio <= longe
}

export function transladar(e: Entidade, dx: number, dy: number): Entidade {
  const t = (p: Ponto): Ponto => ({ x: p.x + dx, y: p.y + dy })
  if (e.tipo === 'linha') return { ...e, inicio: t(e.inicio), fim: t(e.fim) }
  if (e.tipo === 'retangulo') return { ...e, canto1: t(e.canto1), canto2: t(e.canto2) }
  return { ...e, centro: t(e.centro) }
}
