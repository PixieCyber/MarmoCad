import type { Ponto } from '../types'

export function distancia(a: Ponto, b: Ponto): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Ângulo de a para b em graus (0 a 360), com Y para cima. */
export function angulo(a: Ponto, b: Ponto): number {
  const g = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return (g + 360) % 360
}

/** Trava o ponto p no eixo (horizontal ou vertical) mais próximo, a partir de a. */
export function ortogonalizar(a: Ponto, p: Ponto): Ponto {
  return Math.abs(p.x - a.x) >= Math.abs(p.y - a.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y }
}

/** Formata um número em mm: até 1 casa decimal, sem zeros sobrando. */
export function fmt(n: number): string {
  return String(Math.round(n * 10) / 10)
}
