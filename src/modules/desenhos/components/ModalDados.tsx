import { useDesenhoStore } from '../store'
import { Modal } from './Modal'

const entrada = 'w-full rounded border border-slate-300 px-2 py-1.5 text-sm'

/** Dados do projeto: aparecem no cabeçalho do PDF. */
export function ModalDados() {
  const aberto = useDesenhoStore((s) => s.modal === 'dados')
  const d = useDesenhoStore((s) => s.desenho)
  const atualizar = useDesenhoStore((s) => s.atualizarDados)
  const abrirModal = useDesenhoStore((s) => s.abrirModal)
  if (!aberto) return null

  const campo = (rotulo: string, chave: 'nome' | 'marmoraria' | 'cliente' | 'pedido' | 'material', dica?: string) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-slate-700">{rotulo}</span>
      <input
        value={d[chave]}
        onChange={(e) => atualizar({ [chave]: e.target.value })}
        placeholder={dica}
        className={entrada}
      />
    </label>
  )

  return (
    <Modal titulo="Dados do projeto" aoFechar={() => abrirModal(null)}>
      <div className="flex flex-col gap-3">
        {campo('Nome do projeto', 'nome')}
        {campo('Marmoraria', 'marmoraria', 'Nome da marmoraria que produz o desenho')}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {campo('Cliente', 'cliente')}
          {campo('Nº do pedido', 'pedido')}
        </div>
        {campo('Material', 'material', 'Ex.: Granito São Gabriel, 2 cm')}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Observações</span>
          <textarea
            value={d.observacoes}
            onChange={(e) => atualizar({ observacoes: e.target.value })}
            rows={3}
            className={entrada}
          />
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
