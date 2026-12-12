import type { Entidade, Ponto } from '../types'
import {
  distPontoSegmento,
  distancia,
  angulo,
  segmentoTocaCaixa,
  segmentosDe,
  type Caixa,
} from './geometry'
import { anguloDentro, pontoNoAngulo, pontosAproximados } from './arco'
import { segmentosDaCota } from './cotas'
import { cantosDoTexto } from './texto'

/** Segmentos que formam o contorno do objeto (null para o círculo, que é tratado à parte). */
function segmentosDoObjeto(e: Entidade): [Ponto, Ponto][] | null {
  switch (e.tipo) {
    case 'linha':
      return [[e.inicio, e.fim]]
    case 'retangulo':
      return segmentosDe(
        [e.canto1, { x: e.canto2.x, y: e.canto1.y }, e.canto2, { x: e.canto1.x, y: e.canto2.y }],
        true,
      )
    case 'polilinha':
      return segmentosDe(e.pontos, e.fechada)
    case 'cota':
      return segmentosDaCota(e)
    case 'arco':
      return segmentosDe(pontosAproximados(e), false)
    case 'texto':
      return segmentosDe(cantosDoTexto(e), true)
    case 'circulo':
      return null
  }
}

export function limitesDe(e: Entidade): Caixa {
  if (e.tipo === 'circulo') {
    return {
      minX: e.centro.x - e.raio,
      minY: e.centro.y - e.raio,
      maxX: e.centro.x + e.raio,
      maxY: e.centro.y + e.raio,
    }
  }
  const pontos: Ponto[] = (segmentosDoObjeto(e) ?? []).flat()
  if (e.tipo === 'arco') {
    // os extremos (0°, 90°, 180°, 270°) que estão dentro do arco também contam
    for (const g of [0, 90, 180, 270]) if (anguloDentro(e, g)) pontos.push(pontoNoAngulo(e, g))
  }
  return {
    minX: Math.min(...pontos.map((p) => p.x)),
    minY: Math.min(...pontos.map((p) => p.y)),
    maxX: Math.max(...pontos.map((p) => p.x)),
    maxY: Math.max(...pontos.map((p) => p.y)),
  }
}

/** Distância (mm) do ponto até o contorno do objeto. */
export function distanciaAoObjeto(p: Ponto, e: Entidade): number {
  if (e.tipo === 'circulo') return Math.abs(distancia(p, e.centro) - e.raio)
  if (e.tipo === 'arco') {
    if (anguloDentro(e, angulo(e.centro, p))) return Math.abs(distancia(p, e.centro) - e.raio)
    return Math.min(
      distancia(p, pontoNoAngulo(e, e.anguloInicio)),
      distancia(p, pontoNoAngulo(e, e.anguloFim)),
    )
  }
  if (e.tipo === 'texto') {
    const c = cantosDoTexto(e)
    const xs = c.map((q) => q.x)
    const ys = c.map((q) => q.y)
    if (p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys)) return 0
  }
  const segs = segmentosDoObjeto(e) ?? []
  return Math.min(...segs.map(([a, b]) => distPontoSegmento(p, a, b)))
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
  if (e.tipo === 'circulo') {
    // O contorno toca a caixa se o raio está entre a menor e a maior distância do centro à caixa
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
  return (segmentosDoObjeto(e) ?? []).some(([a, b]) => segmentoTocaCaixa(a, b, c))
}

export function transladar(e: Entidade, dx: number, dy: number): Entidade {
  const t = (p: Ponto): Ponto => ({ x: p.x + dx, y: p.y + dy })
  switch (e.tipo) {
    case 'linha':
      return { ...e, inicio: t(e.inicio), fim: t(e.fim) }
    case 'retangulo':
      return { ...e, canto1: t(e.canto1), canto2: t(e.canto2) }
    case 'circulo':
      return { ...e, centro: t(e.centro) }
    case 'polilinha':
      return { ...e, pontos: e.pontos.map(t) }
    case 'arco':
      return { ...e, centro: t(e.centro) }
    case 'cota':
      return { ...e, p1: t(e.p1), p2: t(e.p2) }
    case 'texto':
      return { ...e, pos: t(e.pos) }
  }
}
