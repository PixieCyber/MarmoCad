import { useDesenhoStore } from '../store'
import { mundoParaTela } from '../engine/viewport'
import { FERRAMENTAS } from '../tools/ferramentas'
import type { TipoSnap } from '../engine/snap'
import { fatorAnotacao } from '../engine/cotas'
import type { Entidade, Ponto } from '../types'
import { Forma } from './Entidades'

function MarcadorSnap({ p, tipo }: { p: Ponto; tipo: TipoSnap }) {
  const cor = tipo === 'grade' ? '#94a3b8' : '#16a34a'
  const { x, y } = p
  const props = { stroke: cor, strokeWidth: 1.5, fill: 'none' }
  if (tipo === 'grade')
    return <path d={`M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`} {...props} />
  if (tipo === 'extremo') return <rect x={x - 5} y={y - 5} width={10} height={10} {...props} />
  if (tipo === 'meio') return <path d={`M${x - 6} ${y + 5}H${x + 6}L${x} ${y - 6}Z`} {...props} />
  if (tipo === 'centro') return <circle cx={x} cy={y} r={5} {...props} />
  return <path d={`M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z`} {...props} />
}

/** Camada que mostra a prévia do que está sendo desenhado, o snap e a medida. */
export function Previa() {
  const viewport = useDesenhoStore((s) => s.viewport)
  const ferramenta = useDesenhoStore((s) => s.ferramenta)
  const inicio = useDesenhoStore((s) => s.inicio)
  const rascunho = useDesenhoStore((s) => s.rascunho)
  const atual = useDesenhoStore((s) => s.atual)
  const snap = useDesenhoStore((s) => s.snap)
  const medida = useDesenhoStore((s) => s.medida)
  const escala = useDesenhoStore((s) => s.desenho.escala)

  const ferr = FERRAMENTAS[ferramenta]
  if (!ferr.desenha) return null

  const k = fatorAnotacao(escala, viewport.zoom)

  // Se há medida digitada, a prévia mostra o resultado dela
  let fim: Ponto | null = null
  let previa: Entidade | null = null
  let rotulo = ''
  if (atual) {
    if (ferr.multi && rascunho.length > 0) {
      const m = ferr.multi
      fim = medida && m.aplicarMedida ? (m.aplicarMedida(rascunho, atual, medida) ?? atual) : atual
      previa = m.previa(rascunho, fim)
      rotulo = m.rotulo(rascunho, fim)
    } else if (inicio) {
      fim = medida ? (ferr.aplicarMedida(inicio, atual, medida) ?? atual) : atual
      previa = ferr.criar(inicio, fim)
      rotulo = ferr.rotuloMedida(inicio, fim)
    }
  }

  const tela = fim ? mundoParaTela(fim, viewport) : null
  const linhas = [rotulo, medida ? `Digite: ${medida}▌` : ''].filter(Boolean)
  const largura = Math.max(...linhas.map((l) => l.length), 1) * 7.2 + 12
  const pontosFixos = ferr.multi ? rascunho : inicio ? [inicio] : []

  return (
    <g pointerEvents="none">
      {previa && (
        <g stroke="#2563eb" strokeWidth={1.5} strokeDasharray="6 4" fill="rgba(37,99,235,0.06)">
          <Forma e={previa} v={viewport} k={k} cor="#2563eb" />
          {previa.tipo === 'circulo' && inicio && tela && (
            <line
              x1={mundoParaTela(inicio, viewport).x}
              y1={mundoParaTela(inicio, viewport).y}
              x2={tela.x}
              y2={tela.y}
              fill="none"
            />
          )}
        </g>
      )}

      {pontosFixos.map((p, i) => {
        const t = mundoParaTela(p, viewport)
        return <circle key={i} cx={t.x} cy={t.y} r={3} fill="#2563eb" />
      })}

      {snap && <MarcadorSnap p={mundoParaTela(snap.ponto, viewport)} tipo={snap.tipo} />}

      {tela && linhas.length > 0 && (
        <g fontFamily="ui-monospace, monospace" fontSize={12}>
          <rect
            x={tela.x + 14}
            y={tela.y + 14}
            width={largura}
            height={linhas.length * 17 + 6}
            rx={3}
            fill="white"
            fillOpacity={0.92}
            stroke="#cbd5e1"
          />
          {linhas.map((l, i) => (
            <text key={i} x={tela.x + 20} y={tela.y + 31 + i * 17} fill={i === 0 ? '#1e3a8a' : '#b45309'}>
              {l}
            </text>
          ))}
        </g>
      )}
    </g>
  )
}
