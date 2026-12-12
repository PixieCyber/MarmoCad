import { multiplos, passoRotulo, passosDaGrade } from '../engine/grade'
import { mundoParaTela, telaParaMundo, type Viewport } from '../engine/viewport'
import type { Ponto } from '../types'

export const REGUA_H = 24 // altura da régua superior (px)
export const REGUA_W = 36 // largura da régua esquerda (px)

type Props = { w: number; h: number; viewport: Viewport; cursor: Ponto | null }

export function Reguas({ w, h, viewport, cursor }: Props) {
  const { menor } = passosDaGrade(viewport.zoom)
  const rotulo = passoRotulo(viewport.zoom)
  const p0 = telaParaMundo({ x: 0, y: 0 }, viewport)
  const p1 = telaParaMundo({ x: w, y: h }, viewport)

  const xs = multiplos(p0.x, p1.x, menor)
  const ys = multiplos(p1.y, p0.y, menor)

  const cur = cursor ? mundoParaTela(cursor, viewport) : null

  return (
    <g className="select-none" fontSize="10" fontFamily="ui-monospace, monospace">
      {/* Fundo das réguas */}
      <rect x={0} y={0} width={w} height={REGUA_H} fill="#f1f5f9" />
      <rect x={0} y={0} width={REGUA_W} height={h} fill="#f1f5f9" />

      {/* Régua horizontal */}
      {xs.map((v) => {
        const x = mundoParaTela({ x: v, y: 0 }, viewport).x
        if (x < REGUA_W) return null
        const grande = v % rotulo === 0
        return (
          <g key={`rx${v}`}>
            <line x1={x} x2={x} y1={grande ? 8 : 16} y2={REGUA_H} stroke="#64748b" strokeWidth={1} />
            {grande && (
              <text x={x + 3} y={10} fill="#334155">
                {v}
              </text>
            )}
          </g>
        )
      })}

      {/* Régua vertical */}
      {ys.map((v) => {
        const y = mundoParaTela({ x: 0, y: v }, viewport).y
        if (y < REGUA_H) return null
        const grande = v % rotulo === 0
        return (
          <g key={`ry${v}`}>
            <line y1={y} y2={y} x1={grande ? 20 : 28} x2={REGUA_W} stroke="#64748b" strokeWidth={1} />
            {grande && (
              <text transform={`translate(11 ${y - 3}) rotate(-90)`} fill="#334155">
                {v}
              </text>
            )}
          </g>
        )
      })}

      {/* Marcadores do cursor nas réguas */}
      {cur && cur.x >= REGUA_W && (
        <line x1={cur.x} x2={cur.x} y1={0} y2={REGUA_H} stroke="#dc2626" strokeWidth={1} />
      )}
      {cur && cur.y >= REGUA_H && (
        <line y1={cur.y} y2={cur.y} x1={0} x2={REGUA_W} stroke="#dc2626" strokeWidth={1} />
      )}

      {/* Canto com a unidade */}
      <rect x={0} y={0} width={REGUA_W} height={REGUA_H} fill="#e2e8f0" />
      <text x={8} y={16} fill="#334155">
        mm
      </text>
      <line x1={REGUA_W} x2={REGUA_W} y1={0} y2={h} stroke="#94a3b8" />
      <line x1={0} x2={w} y1={REGUA_H} y2={REGUA_H} stroke="#94a3b8" />
    </g>
  )
}
