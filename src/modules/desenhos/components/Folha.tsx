import { useDesenhoStore } from '../store'
import { mundoParaTela } from '../engine/viewport'

const TAMANHOS = { A4: { w: 297, h: 210 }, A3: { w: 420, h: 297 } } as const

/** Moldura da folha (paisagem) na escala escolhida: mostra o que cabe no papel. */
export function Folha() {
  const folha = useDesenhoStore((s) => s.desenho.folha)
  const escala = useDesenhoStore((s) => s.desenho.escala)
  const viewport = useDesenhoStore((s) => s.viewport)
  if (folha === 'nenhuma') return null

  const t = TAMANHOS[folha]
  const a = mundoParaTela({ x: 0, y: t.h * escala }, viewport)
  const b = mundoParaTela({ x: t.w * escala, y: 0 }, viewport)

  return (
    <g pointerEvents="none">
      <rect
        x={a.x}
        y={a.y}
        width={b.x - a.x}
        height={b.y - a.y}
        fill="rgba(148,163,184,0.06)"
        stroke="#64748b"
        strokeWidth={1}
        strokeDasharray="8 5"
      />
      <text x={a.x + 8} y={a.y + 18} fontSize={12} fill="#64748b" fontFamily="ui-sans-serif, system-ui">
        Folha {folha} · escala 1:{escala} ({t.w * escala} × {t.h * escala} mm no desenho)
      </text>
    </g>
  )
}
