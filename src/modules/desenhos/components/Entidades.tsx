import type { Entidade } from '../types'
import { mundoParaTela, type Viewport } from '../engine/viewport'

export function Forma({ e, v }: { e: Entidade; v: Viewport }) {
  if (e.tipo === 'linha') {
    const a = mundoParaTela(e.inicio, v)
    const b = mundoParaTela(e.fim, v)
    return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
  }
  if (e.tipo === 'retangulo') {
    const a = mundoParaTela(e.canto1, v)
    const b = mundoParaTela(e.canto2, v)
    return (
      <rect
        x={Math.min(a.x, b.x)}
        y={Math.min(a.y, b.y)}
        width={Math.abs(b.x - a.x)}
        height={Math.abs(b.y - a.y)}
      />
    )
  }
  const c = mundoParaTela(e.centro, v)
  return <circle cx={c.x} cy={c.y} r={e.raio * v.zoom} />
}

export function Entidades({ lista, viewport }: { lista: Entidade[]; viewport: Viewport }) {
  return (
    <g stroke="#0f172a" strokeWidth={1.5} fill="none" strokeLinejoin="round">
      {lista.map((e) => (
        <Forma key={e.id} e={e} v={viewport} />
      ))}
    </g>
  )
}
