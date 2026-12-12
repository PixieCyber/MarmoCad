import type { Entidade, Ponto } from '../types'
import { mundoParaTela, type Viewport } from '../engine/viewport'
import { pontosDeSnap } from '../engine/snap'
import { pontoNoAngulo, varredura } from '../engine/arco'
import { fatorAnotacao, geometriaCota, valorCota } from '../engine/cotas'
import { fmt } from '../engine/geometry'

type FormaProps = {
  e: Entidade
  v: Viewport
  /** Fator de anotação (tamanho de texto e setas das cotas) */
  k: number
  /** Cor das cotas (as outras formas herdam a cor do grupo) */
  cor: string
}

/** Área molhada: preenchimento azul translúcido com borda tracejada */
const PROPS_ZONA = { fill: '#3b82f6', fillOpacity: 0.28, stroke: '#2563eb', strokeDasharray: '6 4', strokeWidth: 1 }

export function Forma({ e, v, k, cor }: FormaProps) {
  const T = (p: Ponto) => mundoParaTela(p, v)

  switch (e.tipo) {
    case 'linha': {
      const a = T(e.inicio)
      const b = T(e.fim)
      return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
    }
    case 'retangulo': {
      const a = T(e.canto1)
      const b = T(e.canto2)
      return (
        <rect
          x={Math.min(a.x, b.x)}
          y={Math.min(a.y, b.y)}
          width={Math.abs(b.x - a.x)}
          height={Math.abs(b.y - a.y)}
          {...(e.zona ? PROPS_ZONA : {})}
        />
      )
    }
    case 'circulo': {
      const c = T(e.centro)
      return <circle cx={c.x} cy={c.y} r={e.raio * v.zoom} />
    }
    case 'polilinha': {
      const pts = e.pontos
        .map((p) => {
          const t = T(p)
          return `${t.x},${t.y}`
        })
        .join(' ')
      return e.fechada ? <polygon points={pts} {...(e.zona ? PROPS_ZONA : {})} /> : <polyline points={pts} fill="none" />
    }
    case 'arco': {
      const a = T(pontoNoAngulo(e, e.anguloInicio))
      const b = T(pontoNoAngulo(e, e.anguloFim))
      const r = e.raio * v.zoom
      const grande = varredura(e) > 180 ? 1 : 0
      // anti-horário no desenho (Y para cima) = sweep 0 no SVG
      return <path d={`M${a.x} ${a.y}A${r} ${r} 0 ${grande} 0 ${b.x} ${b.y}`} fill="none" />
    }
    case 'texto': {
      const t = T(e.pos)
      const h = Math.max(e.altura, 3.2 / v.zoom) * v.zoom
      return (
        <text
          x={t.x}
          y={t.y}
          fontSize={h}
          fill={cor === '#0f766e' ? '#0f172a' : cor}
          stroke="none"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          transform={e.angulo ? `rotate(${-e.angulo} ${t.x} ${t.y})` : undefined}
        >
          {e.texto}
        </text>
      )
    }
    case 'cota': {
      const g = geometriaCota(e, k)
      const seg = (p: [Ponto, Ponto], chave: string) => {
        const a = T(p[0])
        const b = T(p[1])
        return <line key={chave} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      }
      const seta = (p: [Ponto, Ponto, Ponto], chave: string) => (
        <polygon
          key={chave}
          points={p.map((q) => `${T(q).x},${T(q).y}`).join(' ')}
          fill={cor}
          stroke="none"
        />
      )
      // O texto fica sempre "de pé": se a linha aponta para a esquerda, gira 180°
      let rot = -g.texto.angulo
      while (rot > 90) rot -= 180
      while (rot <= -90) rot += 180
      const m = T(g.texto.centro)
      return (
        <g stroke={cor} strokeWidth={1} fill="none">
          {seg(g.ext1, 'e1')}
          {seg(g.ext2, 'e2')}
          {seg(g.linha, 'l')}
          {seta(g.seta1, 's1')}
          {seta(g.seta2, 's2')}
          <g transform={`translate(${m.x} ${m.y}) rotate(${rot})`}>
            <text
              y={-0.6 * k * v.zoom}
              fontSize={g.texto.altura * v.zoom}
              textAnchor="middle"
              fill={cor}
              stroke="none"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {fmt(valorCota(e))}
            </text>
          </g>
        </g>
      )
    }
  }
}

type Props = {
  lista: Entidade[]
  viewport: Viewport
  escala: number
  selecao: string[]
  hover: string | null
  /** Deslocamento em mm aplicado aos selecionados durante o arrasto */
  delta: { x: number; y: number } | null
}

export function Entidades({ lista, viewport, escala, selecao, hover, delta }: Props) {
  const selecionadas = lista.filter((e) => selecao.includes(e.id))
  const normais = lista.filter((e) => !selecao.includes(e.id))
  const k = fatorAnotacao(escala, viewport.zoom)

  const dx = delta ? delta.x * viewport.zoom : 0
  const dy = delta ? -delta.y * viewport.zoom : 0

  return (
    <>
      <g stroke="#0f172a" strokeWidth={1.5} fill="none" strokeLinejoin="round">
        {normais.map((e) => {
          const sobre = e.id === hover
          return (
            <g key={e.id} {...(sobre ? { stroke: '#3b82f6', strokeWidth: 2.5 } : {})}>
              <Forma e={e} v={viewport} k={k} cor={sobre ? '#3b82f6' : '#0f766e'} />
            </g>
          )
        })}
      </g>

      <g transform={`translate(${dx} ${dy})`}>
        <g stroke="#2563eb" strokeWidth={2} fill="none" strokeLinejoin="round">
          {selecionadas.map((e) => (
            <Forma key={e.id} e={e} v={viewport} k={k} cor="#2563eb" />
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
