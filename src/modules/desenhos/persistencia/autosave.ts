import { useDesenhoStore } from '../store'
import { gravarMeta, gravarProjeto, jaGravado, listarProjetos, lerMeta } from './db'
import { ehPristino } from './validar'

const ATRASO_MS = 700
let timer: ReturnType<typeof setTimeout> | undefined
let gravando: Promise<void> | null = null

const estado = () => useDesenhoStore.getState()
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Erro desconhecido ao salvar.')

function agendar() {
  clearTimeout(timer)
  timer = setTimeout(() => void gravar(), ATRASO_MS)
}

async function gravar(): Promise<void> {
  clearTimeout(timer)
  // Se já tem uma gravação em andamento, espera ela terminar e reavalia
  if (gravando) {
    await gravando
    if (estado().desenho !== estado().desenhoSalvo) return gravar()
    return
  }
  const d = estado().desenho
  if (d === estado().desenhoSalvo) return

  // Projeto em branco que nunca foi salvo: não precisa gravar
  if (ehPristino(d) && !jaGravado(d.id)) {
    useDesenhoStore.setState({ desenhoSalvo: d, estadoSalvar: 'ok' })
    return
  }

  useDesenhoStore.setState({ estadoSalvar: 'salvando' })
  gravando = (async () => {
    try {
      await gravarProjeto(d)
      await gravarMeta('ultimo', d.id)
      if (estado().desenho === d) useDesenhoStore.setState({ desenhoSalvo: d, estadoSalvar: 'ok', erroSalvar: '' })
      else {
        useDesenhoStore.setState({ estadoSalvar: 'pendente' })
        agendar() // mudou enquanto gravava
      }
    } catch (e) {
      useDesenhoStore.setState({ estadoSalvar: 'erro', erroSalvar: mensagem(e) })
    }
  })()
  try {
    await gravando
  } finally {
    gravando = null
  }
}

/** Grava agora (sem esperar o atraso). Usado ao trocar de projeto, no Ctrl+S e ao sair da página. */
export function salvarAgora(): Promise<void> {
  return gravar()
}

/** Liga o salvamento automático: cada alteração no desenho é gravada no navegador. */
export function iniciarAutosave(): () => void {
  const cancelar = useDesenhoStore.subscribe((s, anterior) => {
    if (s.desenho !== anterior.desenho && s.desenho !== s.desenhoSalvo) {
      if (s.estadoSalvar !== 'salvando') useDesenhoStore.setState({ estadoSalvar: 'pendente' })
      agendar()
    }
  })

  // Ao esconder a aba ou fechar, grava na hora; se ainda houver algo pendente, avisa antes de sair
  const aoEsconder = () => {
    if (document.visibilityState === 'hidden') void gravar()
  }
  const aoSair = (e: BeforeUnloadEvent) => {
    const s = estado()
    if (s.desenho !== s.desenhoSalvo && !(ehPristino(s.desenho) && !jaGravado(s.desenho.id))) {
      void gravar()
      e.preventDefault()
    }
  }
  document.addEventListener('visibilitychange', aoEsconder)
  window.addEventListener('beforeunload', aoSair)

  return () => {
    void gravar() // ao sair da tela, grava o que estiver pendente
    cancelar()
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', aoEsconder)
    window.removeEventListener('beforeunload', aoSair)
  }
}

/** Ao abrir o app: pede armazenamento "persistente" e reabre o último projeto. */
export async function carregarInicial(): Promise<void> {
  try {
    await navigator.storage?.persist?.() // evita que o navegador apague os dados quando faltar espaço
  } catch {
    /* sem problema */
  }
  try {
    const lista = await listarProjetos()
    const ultimo = await lerMeta<string>('ultimo')
    const projeto = lista.find((p) => p.id === ultimo) ?? lista[0]
    // Só substitui o desenho atual se o usuário ainda não começou nada
    if (projeto && ehPristino(estado().desenho)) estado().abrirDesenho(projeto.desenho)
  } catch (e) {
    useDesenhoStore.setState({ estadoSalvar: 'erro', erroSalvar: mensagem(e) })
  }
}
