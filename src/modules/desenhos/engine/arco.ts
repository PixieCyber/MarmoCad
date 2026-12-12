import type { Arco, Ponto } from '../types'

const rad = (g: number) => (g * Math.PI) / 180
const norm = (g: number) => ((g % 360) + 360) % 360

/** Quantos graus o arco percorre (de anguloInicio até anguloFim, sentido anti-horário). */
export function varredura(a: Pick<Arco, 'anguloInicio' | 'anguloFim'>): number {
  const v = norm(a.anguloFim - a.anguloInicio)
  return v === 0 ? 360 : v
}

export function pontoNoAngulo(a: Pick<Arco, 'centro' | 'raio'>, graus: number): Ponto {
  return { x: a.centro.x + a.raio * Math.cos(rad(graus)), y: a.centro.y + a.raio * Math.sin(rad(graus)) }
}

export function anguloDentro(a: Arco, graus: number): boolean {
  return norm(graus - a.anguloInicio) <= varredura(a) + 1e-9
}

export function comprimentoArco(a: Arco): number {
  return a.raio * rad(varredura(a))
}

/** Arco que passa por 3 pontos (início, um ponto qualquer sobre o arco, fim). */
export function arcoDe3Pontos(p1: Ponto, p2: Ponto, p3: Ponto): Arco | null {
  const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y))
  if (Math.abs(d) < 1e-9) return null // pontos alinhados
  const q1 = p1.x * p1.x + p1.y * p1.y
  const q2 = p2.x * p2.x + p2.y * p2.y
  const q3 = p3.x * p3.x + p3.y * p3.y
  const centro = {
    x: (q1 * (p2.y - p3.y) + q2 * (p3.y - p1.y) + q3 * (p1.y - p2.y)) / d,
    y: (q1 * (p3.x - p2.x) + q2 * (p1.x - p3.x) + q3 * (p2.x - p1.x)) / d,
  }
  const raio = Math.hypot(p1.x - centro.x, p1.y - centro.y)
  const ang = (p: Ponto) => norm((Math.atan2(p.y - centro.y, p.x - centro.x) * 180) / Math.PI)
  // Sentido: se p1→p2→p3 gira no sentido anti-horário, o arco vai de p1 a p3; senão, de p3 a p1
  const giro = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x)
  const [ini, fim] = giro > 0 ? [ang(p1), ang(p3)] : [ang(p3), ang(p1)]
  return {
    id: crypto.randomUUID(),
    tipo: 'arco',
    centro,
    raio,
    anguloInicio: ini,
    anguloFim: fim,
  }
}

/** Pontos ao longo do arco (para testes de seleção). */
export function pontosAproximados(a: Arco, n = 32): Ponto[] {
  const v = varredura(a)
  return Array.from({ length: n + 1 }, (_, i) => pontoNoAngulo(a, a.anguloInicio + (v * i) / n))
}
