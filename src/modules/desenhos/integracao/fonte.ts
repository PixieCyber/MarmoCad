import { useSyncExternalStore } from 'react'

/**
 * Ligação com o cadastro de clientes e orçamentos da marmoraria.
 *
 * O editor não conhece o sistema: ele só pede dados a uma "fonte". Quem usa o módulo registra a fonte
 * uma vez, na inicialização do app:
 *
 *   definirFonte({
 *     rotulo: 'Cadastro da marmoraria',
 *     marmoraria: () => 'Marmoraria Cesar Rangel',
 *     listarClientes: async () => meusClientes.map((c) => ({ id: c.id, nome: c.nome })),
 *     listarOrcamentos: async (clienteId) => meusOrcamentos.filter(...).map((o) => ({ id: o.id, numero: o.numero, ... })),
 *   })
 *
 * Sem fonte registrada, o editor continua funcionando com os dados digitados à mão
 * (ou com uma base importada de um arquivo JSON, veja `baseLocal.ts`).
 */

export type ClienteFonte = {
  id: string
  nome: string
  telefone?: string
}

export type OrcamentoFonte = {
  id: string
  /** Número que vai para o campo "Nº do pedido" */
  numero: string
  clienteId?: string
  clienteNome?: string
  material?: string
  observacoes?: string
  /** Texto curto para ajudar a achar o orçamento na lista (ex.: "Cozinha, bancada em L") */
  descricao?: string
}

export type FonteDados = {
  /** Nome mostrado na tela, ex.: "Cadastro da marmoraria" */
  rotulo: string
  marmoraria?: () => string | Promise<string>
  listarClientes: () => Promise<ClienteFonte[]>
  /** Sem `clienteId`, devolve todos os orçamentos */
  listarOrcamentos: (clienteId?: string) => Promise<OrcamentoFonte[]>
  /** Busca um orçamento pelo id (usado ao abrir o desenho a partir de um orçamento). Se faltar, usa `listarOrcamentos`. */
  obterOrcamento?: (id: string) => Promise<OrcamentoFonte | null>
}

let atual: FonteDados | null = null
const ouvintes = new Set<() => void>()

export function definirFonte(f: FonteDados | null) {
  atual = f
  ouvintes.forEach((o) => o())
}

export function obterFonte(): FonteDados | null {
  return atual
}

/** Fonte atual para componentes React (atualiza quando ela muda). */
export function useFonte(): FonteDados | null {
  return useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb)
      return () => ouvintes.delete(cb)
    },
    () => atual,
  )
}
