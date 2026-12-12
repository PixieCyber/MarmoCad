import { useCallback, useEffect, useRef, useState } from 'react'
import { useDesenhoStore } from '../store'
import { listarProjetos, type ProjetoSalvo } from '../persistencia/db'
import {
  abrirProjeto,
  baixarBackup,
  baixarProjeto,
  criarProjeto,
  duplicarProjeto,
  removerProjeto,
  restaurarBackup,
} from '../persistencia/projetos'
import { Modal } from './Modal'

const formatarData = (t: number) =>
  new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const botao = 'rounded border border-slate-300 bg-white px-2.5 py-1 text-xs hover:bg-slate-100'

/** Lista de projetos salvos no navegador, com backup e restauração. */
export function ModalProjetos() {
  const aberto = useDesenhoStore((s) => s.modal === 'projetos')
  return aberto ? <ConteudoProjetos /> : null
}

function ConteudoProjetos() {
  const idAtual = useDesenhoStore((s) => s.desenho.id)
  const abrirModal = useDesenhoStore((s) => s.abrirModal)

  const [lista, setLista] = useState<ProjetoSalvo[] | null>(null)
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)

  const recarregar = useCallback(async () => {
    try {
      setLista(await listarProjetos())
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não foi possível ler os projetos.' })
      setLista([])
    }
  }, [])

  useEffect(() => {
    let vivo = true
    listarProjetos()
      .then((l) => vivo && setLista(l))
      .catch((e) => {
        if (!vivo) return
        setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não foi possível ler os projetos.' })
        setLista([])
      })
    return () => {
      vivo = false
    }
  }, [])


  /** Executa uma ação mostrando erro, se houver. */
  async function rodar(acao: () => Promise<void>, sucesso?: string, fechar = false) {
    try {
      await acao()
      if (fechar) abrirModal(null)
      else {
        if (sucesso) setAviso({ tipo: 'ok', texto: sucesso })
        await recarregar()
      }
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Algo deu errado.' })
    }
  }

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!f) return
    await rodar(async () => {
      const r = await restaurarBackup(f)
      const partes = [
        r.novos && `${r.novos} projeto(s) restaurado(s)`,
        r.copias && `${r.copias} entraram como cópia (já existia uma versão diferente)`,
        r.iguais && `${r.iguais} já estavam salvos`,
        r.invalidos && `${r.invalidos} ignorado(s) por estarem danificados`,
      ].filter(Boolean)
      setAviso({ tipo: r.invalidos && !r.novos && !r.copias ? 'erro' : 'ok', texto: partes.join(' · ') || 'Nada para restaurar.' })
    })
  }

  const termo = busca.trim().toLowerCase()
  const visiveis = (lista ?? []).filter(
    (p) =>
      !termo ||
      [p.nome, p.cliente, p.pedido, p.marmoraria].some((t) => t.toLowerCase().includes(termo)),
  )

  return (
    <Modal titulo="Projetos" aoFechar={() => abrirModal(null)} largura="max-w-2xl">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="rounded bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
            onClick={() => rodar(criarProjeto, undefined, true)}
          >
            + Novo projeto
          </button>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, cliente ou pedido"
            aria-label="Buscar projetos"
            className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>

        {aviso && (
          <p
            role="status"
            className={`rounded px-3 py-2 text-sm ${
              aviso.tipo === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
            }`}
          >
            {aviso.texto}
          </p>
        )}

        <ul className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
          {lista === null && <li className="text-sm text-slate-500">Carregando…</li>}
          {lista !== null && visiveis.length === 0 && (
            <li className="rounded border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
              {lista.length === 0
                ? 'Nenhum projeto salvo ainda. O projeto atual é salvo automaticamente quando você começa a desenhar.'
                : 'Nenhum projeto encontrado.'}
            </li>
          )}
          {visiveis.map((p) => {
            const atual = p.id === idAtual
            return (
              <li
                key={p.id}
                className={`flex flex-col gap-2 rounded border p-3 ${
                  atual ? 'border-blue-300 bg-blue-50' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">
                      {p.nome}
                      {atual && <span className="ml-2 text-xs font-normal text-blue-600">aberto</span>}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {[p.cliente, p.pedido && `Pedido ${p.pedido}`, p.marmoraria].filter(Boolean).join(' · ') ||
                        'Sem dados do cliente'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs text-slate-400">
                    <div>{p.objetos} obj.</div>
                    <div>{formatarData(p.atualizadoEm)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!atual && (
                    <button className={botao} onClick={() => rodar(() => abrirProjeto(p.id), undefined, true)}>
                      Abrir
                    </button>
                  )}
                  <button className={botao} onClick={() => rodar(() => duplicarProjeto(p.id), 'Projeto duplicado.')}>
                    Duplicar
                  </button>
                  <button className={botao} onClick={() => rodar(() => baixarProjeto(p.id))}>
                    Baixar
                  </button>
                  {confirmar === p.id ? (
                    <button
                      className={`${botao} border-red-300 bg-red-600 text-white hover:bg-red-700`}
                      onClick={() => {
                        setConfirmar(null)
                        void rodar(() => removerProjeto(p.id), 'Projeto excluído.')
                      }}
                    >
                      Confirmar exclusão
                    </button>
                  ) : (
                    <button className={`${botao} text-red-600`} onClick={() => setConfirmar(p.id)}>
                      Excluir
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Backup</span>
            <button
              className={botao}
              onClick={() => rodar(async () => void (await baixarBackup()), 'Backup baixado.')}
            >
              Baixar backup de todos
            </button>
            <button className={botao} onClick={() => arquivo.current?.click()}>
              Restaurar backup…
            </button>
            <input
              ref={arquivo}
              type="file"
              accept=".json,application/json"
              onChange={aoEscolherArquivo}
              className="hidden"
              aria-label="Arquivo de backup"
            />
          </div>
          <p className="text-xs text-slate-400">
            Os projetos ficam guardados só neste navegador. Baixe o backup de vez em quando, principalmente antes de
            limpar os dados do navegador. Restaurar nunca apaga nada: o que já existe é mantido.
          </p>
        </div>
      </div>
    </Modal>
  )
}
