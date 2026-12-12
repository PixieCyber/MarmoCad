import type { Entidade } from '../types'
import { mundoParaTela, type Viewport } from '../engine/viewport'
import { pontosDeSnap } from '../engine/snap'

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

type Props = {
  lista: Entidade[]
  viewport: Viewport
  selecao: string[]
  hover: string | null
  /** Deslocamento em mm aplicado aos selecionados durante o arrasto */
  delta: { x: number; y: number } | null
}

export function Entidades({ lista, viewport, selecao, hover, delta }: Props) {
  const selecionadas = lista.filter((e) => selecao.includes(e.id))
  const normais = lista.filter((e) => !selecao.includes(e.id))

  const dx = delta ? delta.x * viewport.zoom : 0
  const dy = delta ? -delta.y * viewport.zoom : 0

  return (
    <>
      <g stroke="#0f172a" strokeWidth={1.5} fill="none" strokeLinejoin="round">
        {normais.map((e) => (
          <g key={e.id} {...(e.id === hover ? { stroke: '#3b82f6', strokeWidth: 2.5 } : {})}>
            <Forma e={e} v={viewport} />
          </g>
        ))}
      </g>

      <g transform={`translate(${dx} ${dy})`}>
        <g stroke="#2563eb" strokeWidth={2} fill="none" strokeLinejoin="round">
          {selecionadas.map((e) => (
            <Forma key={e.id} e={e} v={viewport} />
          ))}
        </g>
        {/* Pontos de controle */}
        <g fill="white" stroke="#2563eb" strokeWidth={1.5}>
          {selecionadas.flatMap((e) =>
            pontosDeSnap([e])
              .filter((p) => p.tipo === 'extremo' || p.tipo === 'centro')
              .map((p, i) => {
                const t = mundoParaTela(p.ponto, viewport)
                return <rect key={`${e.id}-${i}`} x={t.x - 3.5} y={t.y - 3.5} width={7} height={7} />
              }),
          )}
        </g>
      </g>
    </>
  )
}
