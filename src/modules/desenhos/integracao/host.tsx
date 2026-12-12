import { createContext, useContext } from 'react'
import type { ItemPeca } from '../exportar/pecas'

/** O que o sistema que hospeda o editor pode oferecer a ele. Tudo é opcional. */
export type Host = {
  /** Leva a lista de peças ao plano de corte do orçamento. Se faltar, o botão não aparece. */
  aoEnviarPecas?: (orcamentoId: string, pecas: ItemPeca[]) => void | Promise<void>
}

const Contexto = createContext<Host>({})
export const HostProvider = Contexto.Provider
export const useHost = () => useContext(Contexto)
