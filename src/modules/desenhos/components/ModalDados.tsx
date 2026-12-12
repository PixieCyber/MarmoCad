import { useEffect, useRef, useState } from 'react'
import { useDesenhoStore } from '../store'
import { Modal } from './Modal'
import { BuscaCadastro } from './BuscaCadastro'
import { useFonte, type ClienteFonte, type OrcamentoFonte } from '../integracao/fonte'
import { dadosDoOrcamento } from '../integracao/preencher'
import { EXEMPLO_BASE, importarBase, removerBaseLocal } from '../integracao/baseLocal'

const entrada = 'w-full rounded border border-slate-300 px-2 py-1.5 text-sm'
const botaoP = 'rounded border border-slate-300 bg-white px-2.5 py-1 text-xs hover:bg-slate-100'

/** Dados do projeto: vêm do cadastro da marmoraria quando há um, e continuam editáveis à mão. */
export function ModalDados() {
  const aberto = useDesenhoStore((s) => s.modal === 'dados')
  const d = useDesenhoStore((s) => s.desenho)
  const atualizar = useDesenhoStore((s) => s.atualizarDados)
  const abrirModal = useDesenhoStore((s) => s.abrirModal)
  const fonte = useFonte()

  const [clientes, setClientes] = useState<ClienteFonte[]>([])
  const [orcamentos, setOrcamentos] = useState<OrcamentoFonte[]>([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const arquivo = useRef<HTMLInputElement>(null)

  // clientes (e nome da marmoraria, se o campo estiver vazio) ao abrir
  useEffect(() => {
    if (!aberto || !fonte) {
      setClientes([])
      return
    }
    let vivo = true
    setErro('')
    fonte
      .listarClientes()
      .then((l) => vivo && setClientes(l))
      .catch(() => vivo && setErro('Não foi possível ler os clientes do cadastro.'))
    if (!useDesenhoStore.getState().desenho.marmoraria && fonte.marmoraria) {
      Promise.resolve(fonte.marmoraria())
        .then((m) => vivo && m && !useDesenhoStore.getState().desenho.marmoraria && atualizar({ marmoraria: m }))
        .catch(() => {})
    }
    return () => {
      vivo = false
    }
  }, [aberto, fonte, atualizar])

  // orçamentos do cliente escolhido (ou todos, se nenhum)
  useEffect(() => {
    if (!aberto || !fonte) {
      setOrcamentos([])
      return
    }
    let vivo = true
    fonte
      .listarOrcamentos(d.clienteId || undefined)
      .then((l) => vivo && setOrcamentos(l))
      .catch(() => vivo && setErro('Não foi possível ler os orçamentos do cadastro.'))
    return () => {
      vivo = false
    }
  }, [aberto, fonte, d.clienteId])

  if (!aberto) return null

  const nomeDoCliente = (id?: string) => clientes.find((c) => c.id === id)?.nome

  function escolherCliente(id: string) {
    const c = clientes.find((x) => x.id === id)
    if (!c) return
    // trocar de cliente desfaz a ligação com o orçamento anterior (os textos já preenchidos ficam)
    atualizar({ clienteId: c.id, cliente: c.nome, ...(d.clienteId !== c.id ? { orcamentoId: '' } : {}) })
  }

  async function escolherOrcamento(id: string) {
    const o = orcamentos.find((x) => x.id === id)
    if (!o) return
    // a lista pode trazer só o resumo; se a fonte sabe buscar o orçamento inteiro (material, observações), usa ele
    let completo: OrcamentoFonte | null = null
    try {
      completo = (await fonte?.obterOrcamento?.(id)) ?? null
    } catch {
      /* usa o resumo da lista */
    }
    atualizar(dadosDoOrcamento({ ...o, ...completo }, nomeDoCliente(o.clienteId)))
  }

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro('')
    setAviso('')
    try {
      const r = await importarBase(f)
      setAviso(`Base importada: ${r.clientes} cliente(s) e ${r.orcamentos} orçamento(s).`)
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Não foi possível importar.')
    }
  }

  const vinculado = !!(d.clienteId || d.orcamentoId)
  const nomeCadastro = nomeDoCliente(d.clienteId)
  const editado = !!nomeCadastro && nomeCadastro !== d.cliente

  const campo = (rotulo: string, chave: 'nome' | 'marmoraria' | 'cliente' | 'pedido' | 'material', dica?: string) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-slate-700">{rotulo}</span>
      <input value={d[chave]} onChange={(e) => atualizar({ [chave]: e.target.value })} placeholder={dica} className={entrada} />
    </label>
  )

  return (
    <Modal titulo="Dados do projeto" aoFechar={() => abrirModal(null)}>
      <div className="flex flex-col gap-3">
        <section className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3" aria-label="Cadastro da marmoraria">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{fonte ? fonte.rotulo : 'Cadastro da marmoraria'}</h3>
            {vinculado && (
              <span className="flex items-center gap-2 text-xs text-violet-700">
                Ligado ao cadastro{editado ? ' (editado)' : ''}
                <button className={botaoP} onClick={() => atualizar({ clienteId: '', orcamentoId: '' })}>
                  Desligar
                </button>
              </span>
            )}
          </div>

          {fonte ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <BuscaCadastro
                  rotulo="Cliente do cadastro"
                  placeholder="Buscar cliente…"
                  itens={clientes.map((c) => ({ id: c.id, rotulo: c.nome, sub: c.telefone }))}
                  valorId={d.clienteId}
                  aoEscolher={escolherCliente}
                  vazio="Nenhum cliente encontrado"
                />
                <BuscaCadastro
                  rotulo={d.clienteId ? 'Orçamento do cliente' : 'Orçamento'}
                  placeholder="Buscar orçamento ou pedido…"
                  itens={orcamentos.map((o) => ({
                    id: o.id,
                    rotulo: `Pedido ${o.numero}`,
                    sub: [!d.clienteId ? (nomeDoCliente(o.clienteId) ?? o.clienteNome) : '', o.descricao].filter(Boolean).join(' · ') || undefined,
                  }))}
                  valorId={d.orcamentoId}
                  aoEscolher={escolherOrcamento}
                  vazio="Nenhum orçamento encontrado"
                />
              </div>
              <p className="text-xs text-slate-500">
                Escolher preenche os campos abaixo. Você pode editar qualquer um deles à mão, se precisar.
              </p>
              {fonte.rotulo === 'Base importada' && (
                <div className="flex gap-2">
                  <button className={botaoP} onClick={() => arquivo.current?.click()}>
                    Importar outra base…
                  </button>
                  <button className={botaoP} onClick={() => void removerBaseLocal()}>
                    Remover base
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-slate-600">
                O cadastro da marmoraria não está conectado. Preencha à mão ou importe um arquivo com clientes e orçamentos.
              </p>
              <div>
                <button className={botaoP} onClick={() => arquivo.current?.click()}>
                  Importar base (JSON)…
                </button>
              </div>
              <details className="text-xs text-slate-500">
                <summary className="cursor-pointer">Ver formato do arquivo</summary>
                <pre className="mt-1 overflow-x-auto rounded bg-white p-2 text-[11px] leading-snug">{EXEMPLO_BASE}</pre>
              </details>
            </>
          )}
          <input ref={arquivo} type="file" accept=".json,application/json" className="hidden" onChange={aoEscolherArquivo} aria-label="Arquivo da base" />
          {erro && (
            <p role="alert" className="rounded bg-red-50 px-2 py-1 text-xs text-red-700">
              {erro}
            </p>
          )}
          {aviso && (
            <p role="status" className="rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-800">
              {aviso}
            </p>
          )}
        </section>

        {campo('Nome do projeto', 'nome')}
        {campo('Marmoraria', 'marmoraria', 'Nome da marmoraria que produz o desenho')}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {campo('Cliente', 'cliente')}
          {campo('Nº do pedido', 'pedido')}
        </div>
        {campo('Material', 'material', 'Ex.: Granito São Gabriel, 2 cm')}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Observações</span>
          <textarea value={d.observacoes} onChange={(e) => atualizar({ observacoes: e.target.value })} rows={3} className={entrada} />
        </label>
        <p className="text-xs text-slate-400">As alterações são salvas automaticamente neste navegador.</p>
        <button
          onClick={() => abrirModal(null)}
          className="self-end rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Pronto
        </button>
      </div>
    </Modal>
  )
}
