import type { Desenho } from '../types'

/** Projeto como fica guardado no navegador (IndexedDB). */
export type ProjetoSalvo = {
  id: string
  criadoEm: number
  atualizadoEm: number
  // Cópias dos dados principais, para listar sem precisar abrir o desenho
  nome: string
  cliente: string
  pedido: string
  marmoraria: string
  objetos: number
  desenho: Desenho
}

const BANCO = 'marmocad'
const VERSAO = 1
const PROJETOS = 'projetos'
const META = 'meta'

let conexao: Promise<IDBDatabase> | null = null

function abrirBanco(): Promise<IDBDatabase> {
  if (!conexao) {
    conexao = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('Este navegador não permite salvar dados (IndexedDB indisponível).'))
        return
      }
      const req = indexedDB.open(BANCO, VERSAO)
      req.onupgradeneeded = () => {
        req.result.createObjectStore(PROJETOS, { keyPath: 'id' })
        req.result.createObjectStore(META)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('Não foi possível abrir o banco de dados.'))
    })
    conexao.catch(() => {
      conexao = null // permite tentar de novo depois
    })
  }
  return conexao
}

/** Executa uma operação e espera a transação terminar (dados realmente gravados). */
async function executar<T>(
  loja: string,
  modo: IDBTransactionMode,
  operacao: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await abrirBanco()
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(loja, modo)
    const req = operacao(t.objectStore(loja))
    t.oncomplete = () => resolve(req.result)
    t.onerror = () => reject(t.error ?? new Error('Erro ao acessar o banco de dados.'))
    t.onabort = () => reject(t.error ?? new Error('Operação cancelada pelo navegador.'))
  })
}

/** Ids que já existem no banco (usado para não gravar projetos em branco à toa). */
const gravados = new Set<string>()
export const jaGravado = (id: string) => gravados.has(id)

export async function listarProjetos(): Promise<ProjetoSalvo[]> {
  const lista = await executar<ProjetoSalvo[]>(PROJETOS, 'readonly', (s) => s.getAll())
  lista.forEach((p) => gravados.add(p.id))
  return lista.sort((a, b) => b.atualizadoEm - a.atualizadoEm)
}

export async function lerProjeto(id: string): Promise<ProjetoSalvo | undefined> {
  return executar<ProjetoSalvo | undefined>(PROJETOS, 'readonly', (s) => s.get(id))
}

/** Grava (cria ou atualiza). `datas` serve para manter as datas originais ao restaurar um backup. */
export async function gravarProjeto(
  d: Desenho,
  datas?: { criadoEm: number; atualizadoEm: number },
): Promise<ProjetoSalvo> {
  const db = await abrirBanco()
  return new Promise<ProjetoSalvo>((resolve, reject) => {
    const t = db.transaction(PROJETOS, 'readwrite')
    const loja = t.objectStore(PROJETOS)
    const leitura = loja.get(d.id)
    let salvo: ProjetoSalvo | null = null

    leitura.onsuccess = () => {
      const anterior = leitura.result as ProjetoSalvo | undefined
      const agora = Date.now()
      salvo = {
        id: d.id,
        criadoEm: datas?.criadoEm ?? anterior?.criadoEm ?? agora,
        atualizadoEm: datas?.atualizadoEm ?? agora,
        nome: d.nome,
        cliente: d.cliente,
        pedido: d.pedido,
        marmoraria: d.marmoraria,
        objetos: d.entidades.length,
        desenho: d,
      }
      loja.put(salvo)
    }
    t.oncomplete = () => {
      gravados.add(d.id)
      resolve(salvo as ProjetoSalvo)
    }
    t.onerror = () => reject(t.error ?? new Error('Erro ao gravar o projeto.'))
    t.onabort = () => reject(t.error ?? new Error('Gravação cancelada pelo navegador (pouco espaço?).'))
  })
}

export async function excluirProjeto(id: string): Promise<void> {
  await executar(PROJETOS, 'readwrite', (s) => s.delete(id))
  gravados.delete(id)
}

export async function lerMeta<T>(chave: string): Promise<T | undefined> {
  return executar<T | undefined>(META, 'readonly', (s) => s.get(chave))
}

export async function gravarMeta(chave: string, valor: unknown): Promise<void> {
  await executar(META, 'readwrite', (s) => s.put(valor, chave))
}
