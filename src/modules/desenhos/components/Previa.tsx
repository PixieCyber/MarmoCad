import { useDesenhoStore } from '../store'
import { mundoParaTela } from '../engine/viewport'
import { FERRAMENTAS } from '../tools/ferramentas'
import type { TipoSnap } from '../engine/snap'
import { fatorAnotacao } from '../engine/cotas'
import type { Entidade, Ponto } from '../types'
import { fmt } from '../engine/geometry'
import { Forma } from './Entidades'
import { transformacaoAtual } from '../tools/edicao'
import { transformarEntidade } from '../engine/transformar'
import { deslocarEntidade } from '../engine/offset'
import { distanciaAoObjeto } from '../engine/selecao'

function MarcadorSnap({ p, tipo }: { p: Ponto; tipo: TipoSnap }) {
  const cor = tipo === 'grade' ? '#94a3b8' : '#16a34a'
  const { x, y } = p
  const props = { stroke: cor, strokeWidth: 1.5, fill: 'none' }
  if (tipo === 'grade')
    return <path d={`M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`} {...props} />
  if (tipo === 'extremo') return <rect x={x - 5} y={y - 5} width={10} height={10} {...props} />
  if (tipo === 'meio') return <path d={`M${x - 6} ${y + 5}H${x + 6}L${x} ${y - 6}Z`} {...props} />
  if (tipo === 'centro') return <circle cx={x} cy={y} r={5} {...props} />
  if (tipo === 'interseccao') return <path d={`M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}`} {...props} />
  if (tipo === 'perpendicular') return <path d={`M${x - 6} ${y + 6}V${y - 6}M${x - 6} ${y + 6}H${x + 6}M${x - 6} ${y}H${x}V${y + 6}`} {...props} />
  if (tipo === 'proximo') return <path d={`M${x - 6} ${y - 6}H${x + 6}L${x - 6} ${y + 6}H${x + 6}Z`} {...props} />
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
  const entidades = useDesenhoStore((s) => s.desenho.entidades)
  const selecao = useDesenhoStore((s) => s.selecao)
  const alvoId = useDesenhoStore((s) => s.alvoId)
  const distDeslocar = useDesenhoStore((s) => s.distDeslocar)
  const raioFilete = useDesenhoStore((s) => s.raioFilete)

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

  // Comandos de edição: mostra como o resultado ficaria
  const fantasmas: Entidade[] = []
  if (ferr.edicao && atual) {
    if (ferramenta === 'mover' || ferramenta === 'girar' || ferramenta === 'espelhar') {
      const t = transformacaoAtual(ferramenta, rascunho, atual, medida)
      if (t) for (const e of entidades) if (selecao.includes(e.id)) fantasmas.push(transformarEntidade(e, t))
      if (rascunho.length > 0) {
        fim = atual
        rotulo =
          ferramenta === 'mover'
            ? `${fmt(atual.x - rascunho[0].x)} , ${fmt(atual.y - rascunho[0].y)} mm`
            : ferramenta === 'girar' && t
              ? `${fmt(t.giro)}°`
              : ''
      }
    } else if (ferramenta === 'deslocar' && alvoId) {
      const alvo = entidades.find((e) => e.id === alvoId)
      if (alvo) {
        const digitado = parseFloat(medida.replace(',', '.'))
        const d = Number.isFinite(digitado) && digitado > 0 ? digitado : (distDeslocar ?? distanciaAoObjeto(atual, alvo))
        const n = deslocarEntidade(alvo, d, atual)
        if (n) fantasmas.push(n)
        fim = atual
        rotulo = `${fmt(d)} mm`
      }
    } else if (ferramenta === 'arredondar') {
      fim = atual
      rotulo = `Raio ${fmt(raioFilete)} mm`
    } else if (ferramenta === 'deslocar') {
      fim = atual
      rotulo = distDeslocar ? `Distância ${fmt(distDeslocar)} mm` : 'Distância: pelo ponto clicado'
    }
  }

  const tela = fim ? mundoParaTela(fim, viewport) : null
  const linhas = [rotulo, medida ? `Digite: ${medida}▌` : ''].filter(Boolean)
  const largura = Math.max(...linhas.map((l) => l.length), 1) * 7.2 + 12
  const pontosFixos = ferr.multi || ferr.edicao ? rascunho : inicio ? [inicio] : []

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

      {fantasmas.length > 0 && (
        <g stroke="#2563eb" strokeWidth={1.5} strokeDasharray="6 4" fill="rgba(37,99,235,0.06)">
          {fantasmas.map((e, i) => (
            <Forma key={i} e={e} v={viewport} k={k} cor="#2563eb" />
          ))}
        </g>
      )}
      {ferr.edicao && rascunho.length > 0 && tela && (
        <line
          x1={mundoParaTela(rascunho[0], viewport).x}
          y1={mundoParaTela(rascunho[0], viewport).y}
          x2={tela.x}
          y2={tela.y}
          stroke="#2563eb"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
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
