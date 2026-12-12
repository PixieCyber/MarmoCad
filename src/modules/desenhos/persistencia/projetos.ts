import { useDesenhoStore } from '../store'
import { salvarAgora } from './autosave'
import { excluirProjeto, gravarMeta, gravarProjeto, lerProjeto, listarProjetos, type ProjetoSalvo } from './db'
import { normalizarDesenho } from './validar'
import { obterFonte } from '../integracao/fonte'
import { dadosDoOrcamento } from '../integracao/preencher'

const estado = () => useDesenhoStore.getState()

/** Abre um projeto salvo (antes grava o que estava aberto). */
export async function abrirProjeto(id: string): Promise<void> {
  await salvarAgora()
  const p = await lerProjeto(id)
  if (!p) throw new Error('Projeto não encontrado.')
  const d = normalizarDesenho(p.desenho)
  if (!d) throw new Error('Os dados deste projeto estão danificados.')
  estado().abrirDesenho(d)
  await gravarMeta('ultimo', d.id)
}

export async function criarProjeto(): Promise<void> {
  await salvarAgora()
  estado().novoProjeto()
}

/**
 * Abre o desenho ligado a um orçamento. Se ainda não existe, cria um novo já preenchido com os dados do orçamento.
 */
export async function abrirParaOrcamento(orcamentoId: string): Promise<void> {
  await salvarAgora()
  const existente = (await listarProjetos()).find((p) => p.desenho.orcamentoId === orcamentoId)
  if (existente) return abrirProjeto(existente.id)

  estado().novoProjeto()
  const fonte = obterFonte()
  let preencher: Record<string, string> = { orcamentoId }
  if (fonte) {
    try {
      const o = fonte.obterOrcamento
        ? await fonte.obterOrcamento(orcamentoId)
        : ((await fonte.listarOrcamentos()).find((x) => x.id === orcamentoId) ?? null)
      if (o) preencher = { ...dadosDoOrcamento(o), nome: `Orçamento ${o.numero}` }
      const marmoraria = fonte.marmoraria ? await fonte.marmoraria() : ''
      if (marmoraria) preencher.marmoraria = marmoraria
    } catch {
      /* sem o cadastro, o desenho abre só ligado ao orçamento */
    }
  }
  estado().atualizarDados(preencher)
  await salvarAgora()
}

export async function duplicarProjeto(id: string): Promise<void> {
  await salvarAgora()
  const p = await lerProjeto(id)
  const d = p && normalizarDesenho(p.desenho)
  if (!d) throw new Error('Não foi possível duplicar este projeto.')
  await gravarProjeto({ ...d, id: crypto.randomUUID(), nome: `${d.nome} (cópia)` })
}

/** Exclui um projeto. Se for o que está aberto, abre o mais recente (ou um novo). */
export async function removerProjeto(id: string): Promise<void> {
  const aberto = estado().desenho.id === id
  await excluirProjeto(id)
  if (aberto) {
    const restantes = await listarProjetos()
    if (restantes.length) estado().abrirDesenho(restantes[0].desenho)
    else estado().novoProjeto()
  }
}

// ---------- Backup ----------

const FORMATO = 'MarmoCAD'
const VERSAO_BACKUP = 1

function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const dataArquivo = () => new Date().toISOString().slice(0, 10)

/** Nome de arquivo seguro: só letras, números, ponto, hífen e sublinhado. */
function nomeSeguro(t: string): string {
  const limpo = t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return limpo.slice(0, 60) || 'projeto'
}

function empacotar(projetos: ProjetoSalvo[]): string {
  return JSON.stringify(
    {
      app: FORMATO,
      versao: VERSAO_BACKUP,
      exportadoEm: new Date().toISOString(),
      projetos: projetos.map((p) => ({
        id: p.id,
        criadoEm: p.criadoEm,
        atualizadoEm: p.atualizadoEm,
        desenho: p.desenho,
      })),
    },
    null,
    1,
  )
}

/** Baixa um arquivo com TODOS os projetos. */
export async function baixarBackup(): Promise<number> {
  await salvarAgora()
  const todos = await listarProjetos()
  baixar(`marmocad-backup-${dataArquivo()}.json`, empacotar(todos))
  return todos.length
}

/** Baixa um arquivo com um único projeto. */
export async function baixarProjeto(id: string): Promise<void> {
  await salvarAgora()
  const p = await lerProjeto(id)
  if (!p) throw new Error('Projeto não encontrado.')
  baixar(`marmocad-${nomeSeguro(p.desenho.nome)}-${dataArquivo()}.json`, empacotar([p]))
}

export type ResultadoRestauracao = {
  novos: number
  copias: number
  iguais: number
  invalidos: number
}

/**
 * Restaura projetos de um arquivo de backup. Nunca apaga nem sobrescreve nada:
 * - projeto que não existe: entra normalmente;
 * - já existe igual: é ignorado;
 * - já existe mas diferente: entra como cópia "(restaurado)".
 */
export async function restaurarBackup(arquivo: File): Promise<ResultadoRestauracao> {
  if (arquivo.size > 100 * 1024 * 1024) throw new Error('Arquivo grande demais para ser um backup do MarmoCAD.')
  await salvarAgora()

  let dados: unknown
  try {
    dados = JSON.parse(await arquivo.text())
  } catch {
    throw new Error('O arquivo não é um backup válido (não é JSON).')
  }
  const raiz = dados as { app?: unknown; projetos?: unknown } | null
  if (!raiz || raiz.app !== FORMATO || !Array.isArray(raiz.projetos)) {
    throw new Error('Este arquivo não parece ser um backup do MarmoCAD.')
  }

  const r: ResultadoRestauracao = { novos: 0, copias: 0, iguais: 0, invalidos: 0 }
  for (const item of raiz.projetos as Record<string, unknown>[]) {
    const d = normalizarDesenho(item?.desenho)
    if (!d) {
      r.invalidos++
      continue
    }
    const agora = Date.now()
    const atualizadoEm = typeof item.atualizadoEm === 'number' ? item.atualizadoEm : agora
    const criadoEm = typeof item.criadoEm === 'number' ? item.criadoEm : atualizadoEm
    const existente = await lerProjeto(d.id)

    if (!existente) {
      await gravarProjeto(d, { criadoEm, atualizadoEm })
      r.novos++
    } else if (existente.atualizadoEm === atualizadoEm) {
      r.iguais++
    } else {
      await gravarProjeto(
        { ...d, id: crypto.randomUUID(), nome: `${d.nome} (restaurado)` },
        { criadoEm, atualizadoEm },
      )
      r.copias++
    }
  }
  return r
}
