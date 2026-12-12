import { useEffect, useState } from 'react'
import { useDesenhoStore } from '../store'
import { CRITERIOS_MARMORISTA } from '../pecas/catalogo'
import { angulo, areaComSinal, distancia, fmt, perimetro } from '../engine/geometry'
import { comprimentoArco, varredura } from '../engine/arco'
import { valorCota } from '../engine/cotas'
import type { Arco, Circulo, Cota, Entidade, Linha, Polilinha, Ponto, Retangulo } from '../types'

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

/** Linha só de leitura (valor calculado). */
function Info({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-20 shrink-0 text-slate-500">{rotulo}</span>
      <span className="flex-1 text-right font-mono text-slate-700">{valor}</span>
    </div>
  )
}

const m2 = (mm2: number) => `${(Math.abs(mm2) / 1e6).toFixed(3)} m²`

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
      <Info rotulo="Área" valor={m2(w * h)} />
      <Info rotulo="Perímetro" valor={`${fmt(2 * (w + h))} mm`} />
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
      <Info rotulo="Área" valor={m2(Math.PI * e.raio * e.raio)} />
      <Info rotulo="Circunferência" valor={`${fmt(2 * Math.PI * e.raio)} mm`} />
    </>
  )
}

function CamposPolilinha({ e, salvar }: { e: Polilinha; salvar: (n: Entidade) => void }) {
  const mudar = (i: number, p: Ponto) =>
    salvar({ ...e, pontos: e.pontos.map((q, j) => (j === i ? p : q)) })
  return (
    <>
      <Info rotulo="Vértices" valor={String(e.pontos.length)} />
      <Info rotulo="Comprimento" valor={`${fmt(perimetro(e.pontos, e.fechada))} mm`} />
      {e.fechada && <Info rotulo="Área" valor={m2(areaComSinal(e.pontos))} />}
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={e.fechada}
          disabled={e.pontos.length < 3}
          onChange={(ev) => salvar({ ...e, fechada: ev.target.checked })}
        />
        Fechada
      </label>
      <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
        {e.pontos.map((p, i) => (
          <div key={i} className="flex flex-col gap-1">
            <Campo rotulo={`P${i + 1} X`} valor={p.x} onConfirmar={(n) => mudar(i, { ...p, x: n })} />
            <Campo rotulo={`P${i + 1} Y`} valor={p.y} onConfirmar={(n) => mudar(i, { ...p, y: n })} />
          </div>
        ))}
      </div>
    </>
  )
}

const norm360 = (g: number) => ((g % 360) + 360) % 360

function CamposArco({ e, salvar }: { e: Arco; salvar: (n: Entidade) => void }) {
  return (
    <>
      <Campo rotulo="Centro X" valor={e.centro.x} onConfirmar={(n) => salvar({ ...e, centro: { ...e.centro, x: n } })} />
      <Campo rotulo="Centro Y" valor={e.centro.y} onConfirmar={(n) => salvar({ ...e, centro: { ...e.centro, y: n } })} />
      <Campo rotulo="Raio" valor={e.raio} onConfirmar={(n) => Math.abs(n) > 0 && salvar({ ...e, raio: Math.abs(n) })} />
      <Campo rotulo="Ângulo inicial" unidade="°" valor={e.anguloInicio} onConfirmar={(n) => salvar({ ...e, anguloInicio: norm360(n) })} />
      <Campo rotulo="Ângulo final" unidade="°" valor={e.anguloFim} onConfirmar={(n) => salvar({ ...e, anguloFim: norm360(n) })} />
      <Info rotulo="Abertura" valor={`${fmt(varredura(e))}°`} />
      <Info rotulo="Comprimento" valor={`${fmt(comprimentoArco(e))} mm`} />
    </>
  )
}

function CamposCota({ e, salvar }: { e: Cota; salvar: (n: Entidade) => void }) {
  return (
    <>
      <Info rotulo="Medida" valor={`${fmt(valorCota(e))} mm`} />
      <Campo rotulo="Distância" valor={e.offset} onConfirmar={(n) => salvar({ ...e, offset: n })} />
      <Campo rotulo="P1 X" valor={e.p1.x} onConfirmar={(n) => salvar({ ...e, p1: { ...e.p1, x: n } })} />
      <Campo rotulo="P1 Y" valor={e.p1.y} onConfirmar={(n) => salvar({ ...e, p1: { ...e.p1, y: n } })} />
      <Campo rotulo="P2 X" valor={e.p2.x} onConfirmar={(n) => salvar({ ...e, p2: { ...e.p2, x: n } })} />
      <Campo rotulo="P2 Y" valor={e.p2.y} onConfirmar={(n) => salvar({ ...e, p2: { ...e.p2, y: n } })} />
    </>
  )
}

const NOMES = {
  linha: 'Linha',
  retangulo: 'Retângulo',
  circulo: 'Círculo',
  polilinha: 'Polilinha',
  arco: 'Arco',
  cota: 'Cota',
} as const

/** Painel de propriedades do(s) objeto(s) selecionado(s). */
export function Propriedades() {
  const selecao = useDesenhoStore((s) => s.selecao)
  const entidades = useDesenhoStore((s) => s.desenho.entidades)
  const atualizar = useDesenhoStore((s) => s.atualizarEntidade)
  const moverSelecao = useDesenhoStore((s) => s.moverSelecao)
  const duplicar = useDesenhoStore((s) => s.duplicar)
  const apagar = useDesenhoStore((s) => s.apagarSelecao)
  const cotar = useDesenhoStore((s) => s.cotarSelecao)
  const selecionarPeca = useDesenhoStore((s) => s.selecionarPeca)
  const definirCriterio = useDesenhoStore((s) => s.definirCriterio)
  const alternarZona = useDesenhoStore((s) => s.alternarZonaMolhada)
  const definir3d = useDesenhoStore((s) => s.definir3d)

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
  const cotavel = sel.some((e) => ['linha', 'retangulo', 'polilinha', 'circulo'].includes(e.tipo))

  return (
    <aside className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-l border-slate-200 bg-white p-3">
      <h2 className="text-sm font-semibold">
        {unica ? NOMES[unica.tipo] : `${sel.length} objetos selecionados`}
      </h2>

      {unica?.peca && (
        <div className="flex flex-col gap-1 rounded bg-slate-50 p-2">
          <span className="text-xs text-slate-500">Parte da peça: {unica.peca.nome}</span>
          <button className={botao} onClick={() => selecionarPeca(unica.peca!.id)}>
            Selecionar peça inteira
          </button>
          <span className="mt-1 text-[11px] font-semibold text-slate-500">A critério do marmorista</span>
          {CRITERIOS_MARMORISTA.map((c) => {
            const lista = unica.peca!.criterio ?? []
            return (
              <label key={c} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={lista.includes(c)}
                  onChange={(ev) => definirCriterio(unica.peca!.id, ev.target.checked ? [...lista, c] : lista.filter((x) => x !== c))}
                />
                {c}
              </label>
            )
          })}
        </div>
      )}

      {(unica?.tipo === 'retangulo' || (unica?.tipo === 'polilinha' && unica.fechada)) && (
        <label className="flex items-center gap-2 rounded bg-blue-50 p-2 text-xs text-blue-800">
          <input type="checkbox" checked={!!unica.zona} onChange={() => alternarZona(unica.id)} />
          Área molhada
        </label>
      )}

      {unica?.tipo === 'linha' && <CamposLinha e={unica} salvar={salvar} />}
      {unica?.tipo === 'retangulo' && <CamposRetangulo e={unica} salvar={salvar} />}
      {unica?.tipo === 'circulo' && <CamposCirculo e={unica} salvar={salvar} />}
      {unica?.tipo === 'polilinha' && <CamposPolilinha e={unica} salvar={salvar} />}
      {unica?.tipo === 'arco' && <CamposArco e={unica} salvar={salvar} />}
      {unica?.tipo === 'cota' && <CamposCota e={unica} salvar={salvar} />}

      {sel.some((e) => e.tipo !== 'cota' && !e.peca) && (
        <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
          <span className="text-xs font-semibold text-slate-500">3D (Ver em 3D)</span>
          <Campo
            rotulo="Altura"
            valor={sel.find((e) => e.tipo !== 'cota' && !e.peca)?.altura3d ?? 0}
            onConfirmar={(n) => definir3d(selecao, { altura: Math.max(0, n) })}
          />
          <Campo
            rotulo="Elevação"
            valor={sel.find((e) => e.tipo !== 'cota' && !e.peca)?.elev3d ?? 0}
            onConfirmar={(n) => definir3d(selecao, { elev: n })}
          />
          <span className="text-[11px] text-slate-400">
            Retângulo, círculo e polígono fechado viram bloco (sem altura: 20 mm). Linha, arco e polilinha aberta com altura viram parede.
          </span>
        </div>
      )}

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

      {cotavel && (
        <div className="flex flex-col gap-1 border-t border-slate-200 pt-3">
          <button className={botao} onClick={cotar} title="Cria as cotas dos objetos selecionados">
            Cotar automaticamente
          </button>
          <span className="text-[11px] text-slate-400">Linha, retângulo, polilinha e círculo</span>
        </div>
      )}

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
