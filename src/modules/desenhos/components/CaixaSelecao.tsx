import { useDesenhoStore } from '../store'
import { mundoParaTela } from '../engine/viewport'

/** Retângulo da seleção por caixa: azul (janela) ou verde tracejado (cruzamento). */
export function CaixaSelecao() {
  const caixa = useDesenhoStore((s) => s.caixa)
  const viewport = useDesenhoStore((s) => s.viewport)
  if (!caixa) return null

  const a = mundoParaTela(caixa.a, viewport)
  const b = mundoParaTela(caixa.b, viewport)
  const janela = caixa.b.x >= caixa.a.x

  return (
    <rect
      pointerEvents="none"
      x={Math.min(a.x, b.x)}
      y={Math.min(a.y, b.y)}
      width={Math.abs(b.x - a.x)}
      height={Math.abs(b.y - a.y)}
      stroke={janela ? '#2563eb' : '#16a34a'}
      strokeWidth={1}
      strokeDasharray={janela ? undefined : '5 4'}
      fill={janela ? 'rgba(37,99,235,0.10)' : 'rgba(22,163,74,0.10)'}
    />
  )
}
