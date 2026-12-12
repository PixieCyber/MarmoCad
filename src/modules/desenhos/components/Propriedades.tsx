import { useEffect, useState } from 'react'
import { useDesenhoStore } from '../store'
import { angulo, distancia, fmt } from '../engine/geometry'
import type { Circulo, Entidade, Linha, Ponto, Retangulo } from '../types'

/** Campo numérico em mm: confirma ao sair do campo ou apertar Enter. */
function Campo({
  rotulo,
  valor,
  unidade = 'mm',
  onConfirmar,
}: {
  rotulo: string
  valor: number
  unidade?: string
  onConfirmar: (n: number) => void
}) {
  const [texto, setTexto] = useState(fmt(valor))
  const [foco, setFoco] = useState(false)

  useEffect(() => {
    if (!foco) setTexto(fmt(valor))
  }, [valor, foco])

  function confirmar() {
    if (texto === fmt(valor)) return
    const n = parseFloat(texto.replace(',', '.'))
    if (Number.isFinite(n)) onConfirmar(n)
    else setTexto(fmt(valor))
  }

  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-20 shrink-0 text-slate-500">{rotulo}</span>
      <input
        value={texto}
        inputMode="decimal"
        onChange={(e) => setTexto(e.target.value)}
        onFocus={(e) => {
          setFoco(true)
          e.target.select()
        }}
        onBlur={() => {
          setFoco(false)
          confirmar()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setTexto(fmt(valor))
            e.currentTarget.blur()
          }
        }}
        className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-right font-mono"
      />
      <span className="w-6 text-slate-400">{unidade}</span>
    </label>
  )
}

function CamposLinha({ e, salvar }: { e: Linha; salvar: (n: Entidade) => void }) {
  const comp = distancia(e.inicio, e.fim)
  const ang = angulo(e.inicio, e.fim)
  const novoFim = (len: number, grau: number): Ponto => ({
    x: e.inicio.x + len * Math.cos((grau * Math.PI) / 180),
    y: e.inicio.y + len * Math.sin((grau * Math.PI) / 180),
  })
  return (
    <>
      <Campo rotulo="Início X" valor={e.inicio.x} onConfirmar={(n) => salvar({ ...e, inicio: { ...e.inicio, x: n } })} />
      <Campo rotulo="Início Y" valor={e.inicio.y} onConfirmar={(n) => salvar({ ...e, inicio: { ...e.inicio, y: n } })} />
      <Campo rotulo="Fim X" valor={e.fim.x} onConfirmar={(n) => salvar({ ...e, fim: { ...e.fim, x: n } })} />
      <Campo rotulo="Fim Y" valor={e.fim.y} onConfirmar={(n) => salvar({ ...e, fim: { ...e.fim, y: n } })} />
      <Campo
        rotulo="Comprimento"
        valor={comp}
        onConfirmar={(n) => salvar({ ...e, fim: novoFim(Math.abs(n), ang) })}
      />
      <Campo rotulo="Ângulo" unidade="°" valor={ang} onConfirmar={(n) => salvar({ ...e, fim: novoFim(comp, n) })} />
    </>
  )
}

function CamposRetangulo({ e, salvar }: { e: Retangulo; salvar: (n: Entidade) => void }) {
  const x = Math.min(e.canto1.x, e.canto2.x)
  const y = Math.min(e.canto1.y, e.canto2.y)
  const w = Math.abs(e.canto2.x - e.canto1.x)
  const h = Math.abs(e.canto2.y - e.canto1.y)
  const refazer = (nx: number, ny: number, nw: number, nh: number) =>
    salvar({ ...e, canto1: { x: nx, y: ny }, canto2: { x: nx + nw, y: ny + nh } })
  return (
    <>
      <Campo rotulo="Canto X" valor={x} onConfirmar={(n) => refazer(n, y, w, h)} />
      <Campo rotulo="Canto Y" valor={y} onConfirmar={(n) => refazer(x, n, w, h)} />
      <Campo rotulo="Largura" valor={w} onConfirmar={(n) => Math.abs(n) > 0 && refazer(x, y, Math.abs(n), h)} />
      <Campo rotulo="Altura" valor={h} onConfirmar={(n) => Math.abs(n) > 0 && refazer(x, y, w, Math.abs(n))} />
    </>
  )
}

function CamposCirculo({ e, salvar }: { e: Circulo; salvar: (n: Entidade) => void }) {
  return (
    <>
      <Campo rotulo="Centro X" valor={e.centro.x} onConfirmar={(n) => salvar({ ...e, centro: { ...e.centro, x: n } })} />
      <Campo rotulo="Centro Y" valor={e.centro.y} onConfirmar={(n) => salvar({ ...e, centro: { ...e.centro, y: n } })} />
      <Campo rotulo="Raio" valor={e.raio} onConfirmar={(n) => Math.abs(n) > 0 && salvar({ ...e, raio: Math.abs(n) })} />
      <Campo
        rotulo="Diâmetro"
        valor={e.raio * 2}
        onConfirmar={(n) => Math.abs(n) > 0 && salvar({ ...e, raio: Math.abs(n) / 2 })}
      />
    </>
  )
}

const NOMES = { linha: 'Linha', retangulo: 'Retângulo', circulo: 'Círculo' } as const

/** Painel de propriedades do(s) objeto(s) selecionado(s). */
export function Propriedades() {
  const selecao = useDesenhoStore((s) => s.selecao)
  const entidades = useDesenhoStore((s) => s.desenho.entidades)
  const atualizar = useDesenhoStore((s) => s.atualizarEntidade)
  const moverSelecao = useDesenhoStore((s) => s.moverSelecao)
  const duplicar = useDesenhoStore((s) => s.duplicar)
  const apagar = useDesenhoStore((s) => s.apagarSelecao)

  const [dx, setDx] = useState('0')
  const [dy, setDy] = useState('0')

  const sel = entidades.filter((e) => selecao.includes(e.id))
  if (sel.length === 0) return null
  const unica = sel.length === 1 ? sel[0] : null

  const num = (t: string) => {
    const n = parseFloat(t.replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  }
  const botao = 'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100'
  const salvar = (n: Entidade) => atualizar(n.id, n)

  return (
    <aside className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-l border-slate-200 bg-white p-3">
      <h2 className="text-sm font-semibold">
        {unica ? NOMES[unica.tipo] : `${sel.length} objetos selecionados`}
      </h2>

      {unica?.tipo === 'linha' && <CamposLinha e={unica} salvar={salvar} />}
      {unica?.tipo === 'retangulo' && <CamposRetangulo e={unica} salvar={salvar} />}
      {unica?.tipo === 'circulo' && <CamposCirculo e={unica} salvar={salvar} />}

      <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
        <span className="text-xs font-semibold text-slate-500">Mover por</span>
        <div className="flex gap-2">
          <input
            value={dx}
            onChange={(e) => setDx(e.target.value)}
            aria-label="Deslocamento em X"
            className="w-full min-w-0 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
          />
          <input
            value={dy}
            onChange={(e) => setDy(e.target.value)}
            aria-label="Deslocamento em Y"
            className="w-full min-w-0 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
          />
        </div>
        <span className="text-[11px] text-slate-400">dx e dy em mm (Y positivo sobe)</span>
        <button
          className={botao}
          onClick={() => {
            moverSelecao(num(dx), num(dy))
            setDx('0')
            setDy('0')
          }}
        >
          Mover
        </button>
      </div>

      <div className="flex gap-2 border-t border-slate-200 pt-3">
        <button className={botao} onClick={duplicar} title="Duplicar (Ctrl+D)">
          Duplicar
        </button>
        <button className={`${botao} text-red-600`} onClick={apagar} title="Apagar (Delete)">
          Apagar
        </button>
      </div>
    </aside>
  )
}
