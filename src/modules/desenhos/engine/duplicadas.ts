import type { Entidade } from '../types'

const r = (n: number) => String(Math.round(n * 100) / 100)
const p = (q: { x: number; y: number }) => `${r(q.x)},${r(q.y)}`

/** Chave que identifica o objeto pela geometria (mesma chave = um em cima do outro). */
export function chaveDeGeometria(e: Entidade): string {
  switch (e.tipo) {
    case 'linha':
      return `L${[p(e.inicio), p(e.fim)].sort().join('|')}`
    case 'retangulo': {
      const x1 = Math.min(e.canto1.x, e.canto2.x)
      const x2 = Math.max(e.canto1.x, e.canto2.x)
      const y1 = Math.min(e.canto1.y, e.canto2.y)
      const y2 = Math.max(e.canto1.y, e.canto2.y)
      return `R${r(x1)},${r(y1)},${r(x2)},${r(y2)}`
    }
    case 'circulo':
      return `C${p(e.centro)},${r(e.raio)}`
    case 'arco':
      return `A${p(e.centro)},${r(e.raio)},${r(e.anguloInicio)},${r(e.anguloFim)}`
    case 'polilinha':
      return `P${e.fechada ? 1 : 0}${e.pontos.map(p).join(';')}`
    case 'cota':
      return `D${p(e.p1)}|${p(e.p2)}|${r(e.offset)}`
    case 'texto':
      return `T${p(e.pos)}|${e.texto}`
  }
}

/** Ids dos objetos repetidos (o primeiro de cada par fica; os outros são "duplicatas"). */
export function duplicatasExatas(entidades: Entidade[]): string[] {
  const vistos = new Set<string>()
  const sobra: string[] = []
  for (const e of entidades) {
    const k = chaveDeGeometria(e)
    if (vistos.has(k)) sobra.push(e.id)
    else vistos.add(k)
  }
  return sobra
}
