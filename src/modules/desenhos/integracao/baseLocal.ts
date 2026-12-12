import { gravarMeta, lerMeta } from '../persistencia/db'
import { definirFonte, obterFonte, type ClienteFonte, type FonteDados, type OrcamentoFonte } from './fonte'

/**
 * Base de clientes e orçamentos guardada no navegador, importada de um arquivo JSON.
 * Serve para usar e testar o editor sozinho (sem o sistema da marmoraria por trás).
 * Quando o módulo é integrado ao sistema, a fonte real (`definirFonte`) passa na frente.
 */
export type BaseLocal = {
  marmoraria: string
  clientes: ClienteFonte[]
  orcamentos: OrcamentoFonte[]
}

export const EXEMPLO_BASE = `{
  "marmoraria": "Marmoraria Exemplo",
  "clientes": [
    { "id": "c1", "nome": "Maria Souza" }
  ],
  "orcamentos": [
    {
      "id": "o1",
      "numero": "1042",
      "clienteId": "c1",
      "material": "Granito São Gabriel, 2 cm",
      "observacoes": "Meia esquadria",
      "descricao": "Cozinha"
    }
  ]
}`

const CHAVE = 'base'
const MAX_ITENS = 20000
const MAX_BYTES = 20 * 1024 * 1024

const txt = (x: unknown, max = 300): string =>
  typeof x === 'string' ? x.slice(0, max) : typeof x === 'number' && Number.isFinite(x) ? String(x) : ''
const obj = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null

/** Valida e limpa qualquer coisa que venha de arquivo ou do banco. */
export function normalizarBase(x: unknown): BaseLocal | null {
  const o = obj(x)
  if (!o || !Array.isArray(o.clientes) || !Array.isArray(o.orcamentos)) return null

  const clientes: ClienteFonte[] = []
  for (const c of o.clientes.slice(0, MAX_ITENS)) {
    const r = obj(c)
    const id = txt(r?.id, 100)
    const nome = txt(r?.nome, 200)
    if (r && id && nome) clientes.push({ id, nome, telefone: txt(r.telefone, 50) || undefined })
  }

  const orcamentos: OrcamentoFonte[] = []
  for (const q of o.orcamentos.slice(0, MAX_ITENS)) {
    const r = obj(q)
    const id = txt(r?.id, 100)
    const numero = txt(r?.numero, 100)
    if (r && id && numero) {
      orcamentos.push({
        id,
        numero,
        clienteId: txt(r.clienteId, 100) || undefined,
        clienteNome: txt(r.clienteNome, 200) || undefined,
        material: txt(r.material, 300) || undefined,
        observacoes: txt(r.observacoes, 5000) || undefined,
        descricao: txt(r.descricao, 200) || undefined,
      })
    }
  }
  return { marmoraria: txt(o.marmoraria, 200), clientes, orcamentos }
}

function fonteDe(base: BaseLocal): FonteDados {
  return {
    rotulo: 'Base importada',
    marmoraria: () => base.marmoraria,
    listarClientes: async () => [...base.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    listarOrcamentos: async (clienteId) =>
      base.orcamentos.filter((q) => !clienteId || q.clienteId === clienteId),
  }
}

/** Lê a base guardada e a registra como fonte, a menos que o sistema já tenha registrado a sua. */
export async function carregarBaseLocal(): Promise<void> {
  if (obterFonte()) return
  try {
    const base = normalizarBase(await lerMeta<unknown>(CHAVE))
    if (base && !obterFonte()) definirFonte(fonteDe(base))
  } catch {
    /* sem base guardada: segue com dados digitados à mão */
  }
}

export async function importarBase(arquivo: File): Promise<{ clientes: number; orcamentos: number }> {
  if (arquivo.size > MAX_BYTES) throw new Error('O arquivo é grande demais (máximo de 20 MB).')
  let dados: unknown
  try {
    dados = JSON.parse(await arquivo.text())
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  const base = normalizarBase(dados)
  if (!base) throw new Error('Formato não reconhecido. O arquivo precisa ter "clientes" e "orcamentos".')
  if (base.clientes.length === 0 && base.orcamentos.length === 0) {
    throw new Error('Nenhum cliente ou orçamento válido foi encontrado no arquivo.')
  }
  await gravarMeta(CHAVE, base)
  definirFonte(fonteDe(base))
  return { clientes: base.clientes.length, orcamentos: base.orcamentos.length }
}

export async function removerBaseLocal(): Promise<void> {
  await gravarMeta(CHAVE, null)
  definirFonte(null)
}
