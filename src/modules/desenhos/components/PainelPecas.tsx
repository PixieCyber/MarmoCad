import { useMemo, useState } from 'react'
import { useDesenhoStore } from '../store'
import { CATALOGO, CRITERIOS_MARMORISTA, GRUPOS_CATALOGO, lerValores, type PecaCatalogo } from '../pecas/catalogo'
import { limitesDe } from '../engine/selecao'
import { fmt } from '../engine/geometry'
import { Forma } from './Entidades'

/** Desenho em miniatura da peça com as medidas escolhidas. */
function Miniatura({ peca, textos }: { peca: PecaCatalogo; textos: Record<string, string> }) {
  const itens = useMemo(() => peca.gerar(lerValores(peca, textos)), [peca, textos])
  const lim = itens.map((i) => limitesDe(i.e))
  const minX = Math.min(...lim.map((l) => l.minX))
  const minY = Math.min(...lim.map((l) => l.minY))
  const larg = Math.max(...lim.map((l) => l.maxX)) - minX
  const alt = Math.max(...lim.map((l) => l.maxY)) - minY

  const W = 248
  const H = 150
  const M = 14
  const zoom = Math.min((W - 2 * M) / larg, (H - 2 * M) / alt)
  const viewport = {
    zoom,
    offsetX: (W - larg * zoom) / 2 - minX * zoom,
    offsetY: (H + alt * zoom) / 2 + minY * zoom,
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={W} height={H} className="rounded border border-slate-200 bg-slate-50">
        <g stroke="#0f172a" strokeWidth={1.5} fill="none" strokeLinejoin="round">
          {itens.map((i, idx) => (
            <Forma key={idx} e={i.e} v={viewport} k={1} cor="#0f766e" />
          ))}
        </g>
      </svg>
      <span className="font-mono text-[11px] text-slate-500">
        {fmt(larg)} × {fmt(alt)} mm
      </span>
    </div>
  )
}

/** Catálogo de peças prontas: escolhe, ajusta as medidas e insere no desenho. */
export function PainelPecas() {
  const aberto = useDesenhoStore((s) => s.painelPecas)
  const inserir = useDesenhoStore((s) => s.inserirPeca)
  const alternar = useDesenhoStore((s) => s.alternarPainelPecas)

  const [pecaId, setPecaId] = useState(CATALOGO[0].id)
  const [cotar, setCotar] = useState(true)
  const [criterio, setCriterio] = useState<string[]>([])
  // Textos digitados, guardados por peça (ao voltar numa peça, as medidas continuam)
  const [textos, setTextos] = useState<Record<string, Record<string, string>>>({})

  if (!aberto) return null

  const peca = CATALOGO.find((p) => p.id === pecaId) ?? CATALOGO[0]
  const deste = textos[peca.id] ?? {}
  const valorCampo = (id: string, padrao: number) => deste[id] ?? String(padrao)
  const textosCompletos = Object.fromEntries(peca.campos.map((c) => [c.id, valorCampo(c.id, c.padrao)]))

  const mudar = (id: string, valor: string) =>
    setTextos((t) => ({ ...t, [peca.id]: { ...t[peca.id], [id]: valor } }))

  const entrada = 'min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs'

  return (
    <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Peças prontas</h2>
        <button
          onClick={alternar}
          className="rounded px-2 text-lg leading-none text-slate-400 hover:bg-slate-100"
          aria-label="Fechar"
        >
          ×
        </button>
      </div>

      {GRUPOS_CATALOGO.map((g) => (
        <div key={g.id} className="flex flex-col gap-1">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.titulo}</h3>
          <div className="grid grid-cols-2 gap-1">
            {CATALOGO.filter((p) => p.grupo === g.id).map((p) => (
              <button
                key={p.id}
                onClick={() => setPecaId(p.id)}
                className={`rounded border px-2 py-1.5 text-left text-xs ${
                  p.id === peca.id
                    ? 'border-blue-600 bg-blue-50 font-semibold text-blue-700'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                {p.curto ?? p.nome}
              </button>
            ))}
          </div>
        </div>
      ))}

      <p className="text-xs text-slate-500">{peca.descricao}</p>

      <Miniatura peca={peca} textos={textosCompletos} />

      <div className="flex flex-col gap-2">
        {peca.campos.filter((c) => !c.visivel || c.visivel(lerValores(peca, textosCompletos))).map((c) => (
          <label key={c.id} className="flex flex-col gap-0.5 text-xs" title={c.dica}>
            <span className="flex items-center justify-between gap-2">
              <span className="text-slate-600">{c.rotulo}</span>
              {c.opcoes ? (
                <select
                  value={valorCampo(c.id, c.padrao)}
                  onChange={(e) => mudar(c.id, e.target.value)}
                  className={entrada}
                >
                  {c.opcoes.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={valorCampo(c.id, c.padrao)}
                  inputMode="decimal"
                  onChange={(e) => mudar(c.id, e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className={`${entrada} max-w-24`}
                />
              )}
            </span>
            {c.dica && <span className="text-[10px] text-slate-400">{c.dica}</span>}
          </label>
        ))}
      </div>

      <fieldset className="flex flex-col gap-1 rounded border border-slate-200 p-2">
        <legend className="px-1 text-[11px] font-semibold text-slate-500">A critério do marmorista</legend>
        {CRITERIOS_MARMORISTA.map((c) => (
          <label key={c} className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={criterio.includes(c)}
              onChange={(e) => setCriterio((l) => (e.target.checked ? [...l, c] : l.filter((x) => x !== c)))}
            />
            {c}
          </label>
        ))}
      </fieldset>

      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={cotar} onChange={(e) => setCotar(e.target.checked)} />
        Inserir com cotas
      </label>

      <div className="sticky bottom-0 -mx-3 -mb-3 mt-auto border-t border-slate-200 bg-white p-3">
        <button
          onClick={() => inserir(peca.nome, peca.gerar(lerValores(peca, textosCompletos)), cotar, criterio)}
          className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Inserir no desenho
        </button>
      </div>
    </aside>
  )
}
