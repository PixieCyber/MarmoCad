import type { Entidade, Ponto } from '../types'
import { areaComSinal, distPontoSegmento, pontoNoPoligono } from './geometry'

const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Desloca uma polilinha para a esquerda (d > 0) ou para a direita (d < 0), com cantos em "meia-esquadria".
 * Em cantos muito agudos corta o bico (limite de 4 × d) para não disparar.
 */
export function deslocarPontos(pts: Ponto[], fechada: boolean, d: number): Ponto[] {
  const n = pts.length
  const total = fechada ? n : n - 1
  const normais: Ponto[] = []
  const dirs: Ponto[] = []
  for (let i = 0; i < total; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const len = dist(a, b) || 1
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
    dirs.push(u)
    normais.push({ x: -u.y, y: u.x })
  }
  const ad = Math.abs(d)
  const out: Ponto[] = []
  const quinas = fechada ? n : n
  for (let i = 0; i < quinas; i++) {
    const prev = fechada ? (i - 1 + n) % n : i - 1
    const atual = i < total ? i : -1
    if (!fechada && i === 0) {
      out.push({ x: pts[0].x + normais[0].x * d, y: pts[0].y + normais[0].y * d })
      continue
    }
    if (!fechada && i === n - 1) {
      out.push({ x: pts[i].x + normais[total - 1].x * d, y: pts[i].y + normais[total - 1].y * d })
      continue
    }
    const iPrev = prev
    const iAt = atual
    const n1 = normais[iPrev]
    const n2 = normais[iAt]
    const u1 = dirs[iPrev]
    const u2 = dirs[iAt]
    const p1 = { x: pts[i].x + n1.x * d, y: pts[i].y + n1.y * d }
    const p2 = { x: pts[i].x + n2.x * d, y: pts[i].y + n2.y * d }
    // interseção das duas retas deslocadas
    const den = u1.x * u2.y - u1.y * u2.x
    if (Math.abs(den) < 1e-9) {
      out.push(p2)
      continue
    }
    const t = ((p2.x - p1.x) * u2.y - (p2.y - p1.y) * u2.x) / den
    const q = { x: p1.x + u1.x * t, y: p1.y + u1.y * t }
    if (dist(q, pts[i]) > 4 * ad + 1e-6) out.push(p1, p2)
    else out.push(q)
  }
  return out
}

/**
 * Cópia paralela do objeto a `d` mm de distância, do lado em que está `lado` (um ponto qualquer).
 * Devolve null quando não dá (círculo que some, tipo de objeto sem paralela...).
 */
export function deslocarEntidade(e: Entidade, d: number, lado: Ponto): Entidade | null {
  d = Math.abs(d)
  if (d < 1e-6) return null
  const id = crypto.randomUUID()
  switch (e.tipo) {
    case 'linha': {
      const len = dist(e.inicio, e.fim)
      if (len < 1e-9) return null
      const n = { x: -(e.fim.y - e.inicio.y) / len, y: (e.fim.x - e.inicio.x) / len }
      const s = (lado.x - e.inicio.x) * n.x + (lado.y - e.inicio.y) * n.y >= 0 ? 1 : -1
      const t = { x: n.x * d * s, y: n.y * d * s }
      return { id, tipo: 'linha', inicio: { x: e.inicio.x + t.x, y: e.inicio.y + t.y }, fim: { x: e.fim.x + t.x, y: e.fim.y + t.y } }
    }
    case 'circulo': {
      const raio = dist(lado, e.centro) > e.raio ? e.raio + d : e.raio - d
      return raio > 1e-6 ? { id, tipo: 'circulo', centro: e.centro, raio } : null
    }
    case 'arco': {
      const raio = dist(lado, e.centro) > e.raio ? e.raio + d : e.raio - d
      return raio > 1e-6 ? { id, tipo: 'arco', centro: e.centro, raio, anguloInicio: e.anguloInicio, anguloFim: e.anguloFim } : null
    }
    case 'retangulo': {
      const x1 = Math.min(e.canto1.x, e.canto2.x)
      const x2 = Math.max(e.canto1.x, e.canto2.x)
      const y1 = Math.min(e.canto1.y, e.canto2.y)
      const y2 = Math.max(e.canto1.y, e.canto2.y)
      const dentro = lado.x > x1 && lado.x < x2 && lado.y > y1 && lado.y < y2
      const k = dentro ? -d : d
      if (x2 - x1 + 2 * k <= 1e-6 || y2 - y1 + 2 * k <= 1e-6) return null
      return { id, tipo: 'retangulo', canto1: { x: x1 - k, y: y1 - k }, canto2: { x: x2 + k, y: y2 + k } }
    }
    case 'polilinha': {
      if (e.pontos.length < 2) return null
      let esquerda: boolean
      if (e.fechada) {
        const dentro = pontoNoPoligono(lado, e.pontos)
        const ccw = areaComSinal(e.pontos) > 0
        esquerda = dentro === ccw // CCW: o lado esquerdo é o de dentro
      } else {
        let melhor = Infinity
        esquerda = true
        for (let i = 0; i < e.pontos.length - 1; i++) {
          const a = e.pontos[i]
          const b = e.pontos[i + 1]
          const dd = distPontoSegmento(lado, a, b)
          if (dd < melhor) {
            melhor = dd
            esquerda = (b.x - a.x) * (lado.y - a.y) - (b.y - a.y) * (lado.x - a.x) >= 0
          }
        }
      }
      const pts = deslocarPontos(e.pontos, e.fechada, esquerda ? d : -d)
      if (pts.length < 2) return null
      if (e.fechada && Math.abs(areaComSinal(pts)) < 1) return null
      // encolher demais vira um polígono "do avesso": descarta
      if (e.fechada) {
        const a0 = areaComSinal(e.pontos)
        const dentroDe = esquerda === a0 > 0
        if (dentroDe && Math.sign(areaComSinal(pts)) !== Math.sign(a0)) return null
      }
      return { id, tipo: 'polilinha', pontos: pts, fechada: e.fechada }
    }
    default:
      return null
  }
}
