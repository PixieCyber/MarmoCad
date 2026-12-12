import { useEffect } from 'react'
import { HostProvider, type Host } from '../integracao/host'
import { definirFonte, type FonteDados } from '../integracao/fonte'
import { abrirParaOrcamento } from '../persistencia/projetos'
import { Canvas } from './Canvas'
import { Barra } from './Barra'
import { Propriedades } from './Propriedades'
import { PainelPecas } from './PainelPecas'
import { useDesenhoStore } from '../store'
import { ESCALAS_EXPORTAR } from '../exportar/folha'
import { ModalExportar } from './ModalExportar'
import { ModalTridi } from './ModalTridi'
import { ModalDados } from './ModalDados'
import { ModalProjetos } from './ModalProjetos'
import { useAtalhos } from '../useAtalhos'
import { carregarBaseLocal } from '../integracao/baseLocal'
import { carregarInicial, iniciarAutosave } from '../persistencia/autosave'
import { ehPristino } from '../persistencia/validar'
import { PX_POR_MM } from '../engine/viewport'
import { FERRAMENTAS } from '../tools/ferramentas'
import type { Folha } from '../types'

const ESCALAS = ESCALAS_EXPORTAR

export type EditorProps = {
  /** Mostra o botão "← Sistema" no cabeçalho */
  aoVoltar?: () => void
  /** Abre (ou cria) o desenho ligado a este orçamento ao iniciar */
  orcamentoId?: string
  /** Cadastro de clientes e orçamentos do sistema que hospeda o editor */
  fonte?: FonteDados
} & Host

/** O editor completo (cabeçalho, barras, desenho, painéis e janelas). Ocupa toda a altura disponível. */
export function Editor({ aoVoltar, orcamentoId, fonte, aoEnviarPecas }: EditorProps) {
  useAtalhos()

  // Liga o salvamento automático, registra o cadastro do sistema e abre o projeto certo
  useEffect(() => {
    const parar = iniciarAutosave()
    if (fonte) definirFonte(fonte)
    if (orcamentoId) void abrirParaOrcamento(orcamentoId)
    else void carregarInicial()
    if (!fonte) void carregarBaseLocal()
    return () => {
      parar()
      if (fonte) definirFonte(null)
    }
  }, [fonte, orcamentoId])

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
  const aviso = useDesenhoStore((s) => s.aviso)
  const alvoId = useDesenhoStore((s) => s.alvoId)

  const centro = { x: tamanho.w / 2, y: tamanho.h / 2 }
  const botao =
    'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100 active:bg-slate-200'
  const toggle = (ativo: boolean) =>
    `rounded px-2 py-0.5 text-xs font-semibold ${
      ativo ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
    }`

  return (
    <HostProvider value={{ aoEnviarPecas }}>
      <div className="flex h-dvh flex-col bg-slate-50 text-slate-800">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-4 py-2">
          {aoVoltar && (
            <button className={botao} onClick={aoVoltar} title="Voltar ao sistema">
              ← Sistema
            </button>
          )}
          <h1 className="text-lg font-bold text-blue-600">MarmoCAD</h1>
          <button className={botao} onClick={() => abrirModal('projetos')}>
            Projetos
          </button>
          <button className={botao} onClick={() => abrirModal('tridi')} title="Ver as peças em 3D">
            Ver em 3D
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
          {aviso && (
            <span role="status" className="rounded bg-amber-100 px-2 py-0.5 font-sans font-semibold text-amber-900">
              {aviso}
            </span>
          )}
          <span className="font-sans text-slate-700">
            {FERRAMENTAS[ferramenta].dica(rascunho.length > 0 ? rascunho.length : inicio || alvoId ? 1 : 0)}
          </span>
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
        <ModalTridi />
      </div>
    </HostProvider>
  )
}
