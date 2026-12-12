import type { OrcamentoFonte } from './fonte'

/** Campos do projeto que um orçamento do cadastro preenche (só o que o orçamento realmente tem). */
export function dadosDoOrcamento(o: OrcamentoFonte, nomeCliente?: string) {
  const nome = nomeCliente ?? o.clienteNome
  return {
    orcamentoId: o.id,
    pedido: o.numero,
    ...(o.clienteId ? { clienteId: o.clienteId } : {}),
    ...(nome ? { cliente: nome } : {}),
    ...(o.material ? { material: o.material } : {}),
    ...(o.observacoes ? { observacoes: o.observacoes } : {}),
  }
}
