import { useEffect } from 'react'
import { Canvas } from './modules/desenhos/components/Canvas'
import { Barra } from './modules/desenhos/components/Barra'
import { Propriedades } from './modules/desenhos/components/Propriedades'
import { PainelPecas } from './modules/desenhos/components/PainelPecas'
import { useDesenhoStore } from './modules/desenhos/store'
import { ESCALAS_EXPORTAR } from './modules/desenhos/exportar/folha'
import { ModalExportar } from './modules/desenhos/components/ModalExportar'
import { ModalDados } from './modules/desenhos/components/ModalDados'
import { ModalProjetos } from './modules/desenhos/components/ModalProjetos'
import { useAtalhos } from './modules/desenhos/useAtalhos'
import { carregarInicial, iniciarAutosave } from './modules/desenhos/persistencia/autosave'
import { ehPristino } from './modules/desenhos/persistencia/validar'
import { PX_POR_MM } from './modules/desenhos/engine/viewport'
import { FERRAMENTAS } from './modules/desenhos/tools/ferramentas'
import type { Folha } from './modules/desenhos/types'

const ESCALAS = ESCALAS_EXPORTAR

export default function App() {
  useAtalhos()

  // Liga o salvamento automático e reabre o último projeto
  useEffect(() => {
    const parar = iniciarAutosave()
    void carregarInicial()
    return parar
  }, [])

  const zoom = useDesenhoStore((s) => s.viewport.zoom)
  const atual = useDesenhoStore((s) => s.atual)
  const tamanho = useDesenhoStore((s) => s.tamanho)
  const ferramenta = useDesenhoStore((s) => s.ferramenta)
  const inicio = useDesenhoStore((s) => s.inicio)
  const rascunho = useDesenhoStore((s) => s.rascunho)
  const desenho = useDesenhoStore((s) => s.desenho)
  const estadoSalvar = useDesenhoStore((s) => s.estadoSalvar)
  const erroSalvar = useDesenhoStore((s) => s.erroSalvar)
  const abrirModal = useDesenhoStore((s) => s.abrirModal)
  const enquadrarTudo = useDesenhoStore((s) => s.enquadrarTudo)
  const escala = useDesenhoStore((s) => s.desenho.escala)
  const folha = useDesenhoStore((s) => s.desenho.folha)
  const definirEscala = useDesenhoStore((s) => s.definirEscala)
  const definirFolha = useDesenhoStore((s) => s.definirFolha)
  const ortogonal = useDesenhoStore((s) => s.ortogonal)
  const snapAtivo = useDesenhoStore((s) => s.snapAtivo)
  const qtd = useDesenhoStore((s) => s.desenho.entidades.length)
  const zoomEm = useDesenhoStore((s) => s.zoomEm)
  const enquadrar = useDesenhoStore((s) => s.enquadrar)
  const alternarOrtogonal = useDesenhoStore((s) => s.alternarOrtogonal)
  const alternarSnap = useDesenhoStore((s) => s.alternarSnap)
  const desfazer = useDesenhoStore((s) => s.desfazer)
  const refazer = useDesenhoStore((s) => s.refazer)
  const podeDesfazer = useDesenhoStore((s) => s.passado.length > 0)
  const podeRefazer = useDesenhoStore((s) => s.futuro.length > 0)
  const nSel = useDesenhoStore((s) => s.selecao.length)

  const centro = { x: tamanho.w / 2, y: tamanho.h / 2 }
  const botao =
    'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100 active:bg-slate-200'
  const toggle = (ativo: boolean) =>
    `rounded px-2 py-0.5 text-xs font-semibold ${
      ativo ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
    }`

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-800">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-4 py-2">
        <h1 className="text-lg font-bold text-blue-600">MarmoCAD</h1>
        <button className={botao} onClick={() => abrirModal('projetos')}>
          Projetos
        </button>
        <button className={botao} onClick={() => abrirModal('exportar')} title="PDF, PNG e lista de peças">
          Exportar
        </button>
        <button
          onClick={() => abrirModal('dados')}
          title="Dados do projeto (cliente, pedido, marmoraria…)"
          className="flex min-w-0 max-w-64 flex-col items-start rounded px-2 py-0.5 text-left hover:bg-slate-100"
        >
          <span className="max-w-full truncate text-sm font-semibold">{desenho.nome}</span>
          <span className="max-w-full truncate text-[11px] text-slate-500">
            {[desenho.cliente, desenho.pedido && `Pedido ${desenho.pedido}`].filter(Boolean).join(' · ') ||
              'Clique para preencher os dados'}
          </span>
        </button>
        <span
          role="status"
          title={erroSalvar}
          className={`text-xs ${estadoSalvar === 'erro' ? 'font-semibold text-red-600' : 'text-slate-400'}`}
        >
          {estadoSalvar === 'erro'
            ? '⚠ Não salvo'
            : estadoSalvar === 'salvando'
              ? 'Salvando…'
              : estadoSalvar === 'pendente'
                ? 'Alterações pendentes…'
                : ehPristino(desenho)
                  ? 'Novo projeto'
                  : '✓ Salvo'}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-xs text-slate-500">
            Escala
            <select
              value={escala}
              onChange={(e) => definirEscala(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-1 py-1 text-sm text-slate-800"
            >
              {ESCALAS.map((n) => (
                <option key={n} value={n}>
                  1:{n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs text-slate-500">
            Folha
            <select
              value={folha}
              onChange={(e) => definirFolha(e.target.value as Folha)}
              className="rounded border border-slate-300 bg-white px-1 py-1 text-sm text-slate-800"
            >
              <option value="nenhuma">—</option>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
            </select>
          </label>
          <button className={`${botao} disabled:opacity-40`} onClick={desfazer} disabled={!podeDesfazer} title="Desfazer (Ctrl+Z)">
            ↶ Desfazer
          </button>
          <button className={`${botao} disabled:opacity-40`} onClick={refazer} disabled={!podeRefazer} title="Refazer (Ctrl+Y)">
            Refazer ↷
          </button>
          <button className={botao} onClick={() => zoomEm(centro, 1 / 1.25)} title="Diminuir zoom">
            −
          </button>
          <button className={botao} onClick={() => zoomEm(centro, 1.25)} title="Aumentar zoom">
            +
          </button>
          <button className={botao} onClick={enquadrar} title="Volta para a origem (0, 0)">
            Origem
          </button>
          <button className={botao} onClick={enquadrarTudo} title="Mostra todo o desenho">
            Tudo
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <Barra />
        <PainelPecas />
        <main className="min-w-0 flex-1">
          <Canvas />
        </main>
        <Propriedades />
      </div>

      <footer className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-200 bg-white px-4 py-1 font-mono text-xs text-slate-600">
        <span className="font-sans text-slate-700">{FERRAMENTAS[ferramenta].dica(rascunho.length > 0 ? rascunho.length : inicio ? 1 : 0)}</span>
        <span className="ml-auto flex items-center gap-3">
          <button className={toggle(snapAtivo)} onClick={alternarSnap} title="Snap (F3)">
            SNAP
          </button>
          <button className={toggle(ortogonal)} onClick={alternarOrtogonal} title="Ortogonal (F8)">
            ORTO
          </button>
          <span>X: {atual ? atual.x.toFixed(1) : '—'}</span>
          <span>Y: {atual ? atual.y.toFixed(1) : '—'}</span>
          <span>{nSel > 0 ? `${nSel} de ${qtd} sel.` : `${qtd} obj.`}</span>
          <span>Zoom: {Math.round((zoom / PX_POR_MM) * 100)}%</span>
        </span>
      </footer>
      <ModalProjetos />
      <ModalDados />
      <ModalExportar />
    </div>
  )
}
