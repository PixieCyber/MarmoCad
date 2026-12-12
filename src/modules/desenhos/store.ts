import { create } from 'zustand'
import { novoDesenho, type Desenho, type Entidade, type Folha, type GrupoPeca, type Polilinha, type Ponto } from './types'
import { ZOOM_MAX, ZOOM_MIN, mover, telaParaMundo, zoomNoPonto, type Viewport } from './engine/viewport'
import { calcularSnap, type TipoSnap } from './engine/snap'
import { caixaDe, distancia, ortogonalizar } from './engine/geometry'
import { cotasAutomaticas } from './engine/cotasAuto'
import { limitesDe } from './engine/selecao'
import { passosDaGrade } from './engine/grade'
import type { ItemGerado } from './pecas/catalogo'
import { dentroDaCaixa, entidadeNoPonto, tocaCaixa, transladar } from './engine/selecao'
import { FERRAMENTAS, type FerramentaId } from './tools/ferramentas'

type Caixa = { a: Ponto; b: Ponto; soma: boolean }
type Arrasto = { base: Ponto; delta: Ponto }

type DadosProjeto = Pick<Desenho, 'nome' | 'marmoraria' | 'cliente' | 'clienteId' | 'orcamentoId' | 'pedido' | 'material' | 'observacoes'>

export type EstadoSalvar = 'ok' | 'pendente' | 'salvando' | 'erro'

export type Modal = 'projetos' | 'dados' | 'exportar' | 'tridi' | null

type Estado = {
  desenho: Desenho
  /** Última versão gravada no navegador (ou carregada de lá): se for diferente de `desenho`, há algo a salvar */
  desenhoSalvo: Desenho | null
  estadoSalvar: EstadoSalvar
  erroSalvar: string
  /** Janela aberta no momento */
  modal: Modal
  viewport: Viewport
  /** Tamanho da área de desenho em px */
  tamanho: { w: number; h: number }

  ferramenta: FerramentaId
  ortogonal: boolean
  snapAtivo: boolean

  /** Posição livre do mouse em mm (null fora da área) */
  cursor: Ponto | null
  /** Ponto efetivo (depois de snap e ortogonal) */
  atual: Ponto | null
  /** Tipo de snap em uso e onde */
  snap: { ponto: Ponto; tipo: TipoSnap } | null
  /** Primeiro ponto da entidade em desenho (null = nada em andamento) */
  inicio: Ponto | null
  /** Pontos já fixados nas ferramentas de vários cliques (polilinha, arco, cota) */
  rascunho: Ponto[]
  /** Medida digitada pelo teclado */
  medida: string

  /** Ids dos objetos selecionados */
  selecao: string[]
  /** Objeto sob o mouse (ferramenta selecionar) */
  hover: string | null
  /** Movimento em andamento (arrastar objetos) */
  arrasto: Arrasto | null
  /** Caixa de seleção em andamento */
  caixa: Caixa | null

  passado: Entidade[][]
  futuro: Entidade[][]
  areaTransferencia: Entidade[]

  painelPecas: boolean

  definirTamanho: (w: number, h: number) => void
  panear: (dx: number, dy: number) => void
  zoomEm: (pontoTela: Ponto, fator: number) => void
  enquadrar: () => void

  selecionarFerramenta: (f: FerramentaId) => void
  alternarOrtogonal: () => void
  alternarSnap: () => void
  moverPonteiro: (pontoTela: Ponto) => void
  sairDaArea: () => void
  clicar: () => void
  digitar: (c: string) => void
  apagarChar: () => void
  confirmarMedida: () => void
  cancelar: () => void
  fecharPolilinha: () => void
  definirEscala: (escala: number) => void
  definirFolha: (folha: Folha) => void
  cotarSelecao: () => void
  /** Define a altura da extrusão e a elevação 3D dos objetos (só os desenhos livres). */
  definir3d: (ids: string[], v: { altura?: number; elev?: number }) => void
  alternarPainelPecas: () => void
  enquadrarTudo: () => void
  abrirDesenho: (d: Desenho) => void
  novoProjeto: () => void
  atualizarDados: (dados: Partial<DadosProjeto>) => void
  abrirModal: (m: Modal) => void
  inserirPeca: (nome: string, itens: ItemGerado[], cotar: boolean, criterio?: string[]) => void
  /** Define os itens "a critério do marmorista" de uma peça (todos os objetos do grupo). */
  definirCriterio: (grupoId: string, criterio: string[]) => void
  /** Marca ou desmarca um retângulo/polígono fechado como área molhada. */
  alternarZonaMolhada: (id: string) => void
  selecionarPeca: (grupoId: string) => void

  pressionarSelecao: (soma: boolean) => void
  soltarSelecao: () => void
  selecionarTudo: () => void
  apagarSelecao: () => void
  moverSelecao: (dx: number, dy: number) => void
  copiar: () => void
  colar: () => void
  duplicar: () => void
  atualizarEntidade: (id: string, nova: Entidade) => void
  desfazer: () => void
  refazer: () => void
}

const ZOOM_INICIAL = 0.2 // 1 m = 200 px
const MARGEM = 60
const LIMITE_HISTORICO = 200
const TOLERANCIA_PX = 8
/** Deslocamento de cada colagem, em mm */
const DESLOCAMENTO_COLAR = 100
/** Largura do painel de propriedades (w-60 = 240 px), que aparece quando algo é selecionado */
const LARGURA_PROPRIEDADES = 240

function vistaInicial(h: number): Viewport {
  return { zoom: ZOOM_INICIAL, offsetX: MARGEM, offsetY: h - MARGEM }
}

/** Vista que enquadra todos os objetos na área de desenho (w × h px). */
function vistaParaEntidades(entidades: Entidade[], w: number, h: number): Viewport {
  if (entidades.length === 0 || w <= 0 || h <= 0) return vistaInicial(h > 0 ? h : 600)
  const lim = entidades.map(limitesDe)
  const minX = Math.min(...lim.map((l) => l.minX))
  const minY = Math.min(...lim.map((l) => l.minY))
  const maxX = Math.max(...lim.map((l) => l.maxX))
  const maxY = Math.max(...lim.map((l) => l.maxY))
  const bw = Math.max(maxX - minX, 1)
  const bh = Math.max(maxY - minY, 1)
  const zoom = Math.min(
    ZOOM_MAX,
    Math.max(ZOOM_MIN, Math.min((w - 2 * MARGEM) / bw, (h - 2 * MARGEM) / bh, 2)),
  )
  return {
    zoom,
    offsetX: w / 2 - ((minX + maxX) / 2) * zoom,
    offsetY: h / 2 + ((minY + maxY) / 2) * zoom,
  }
}

export const useDesenhoStore = create<Estado>()((set, get) => {
  /** Altera a lista de entidades guardando o estado anterior para desfazer. */
  function mutar(fn: (lista: Entidade[]) => Entidade[]) {
    const s = get()
    const nova = fn(s.desenho.entidades)
    set({
      passado: [...s.passado.slice(-(LIMITE_HISTORICO - 1)), s.desenho.entidades],
      futuro: [],
      desenho: { ...s.desenho, entidades: nova },
    })
  }

  /** Cria a entidade com o ponto final `fim` e prepara o próximo passo. */
  function concluir(fim: Ponto) {
    const s = get()
    if (!s.inicio) return
    const ferr = FERRAMENTAS[s.ferramenta]
    const ent: Entidade | null = ferr.criar(s.inicio, fim)
    if (ent) mutar((l) => [...l, ent])
    set({ inicio: ent && ferr.encadeia ? fim : null, medida: '' })
  }

  const limpar = { rascunho: [] as Ponto[], inicio: null, medida: '' }

  /** Termina a polilinha em andamento (aberta ou fechada). */
  function finalizarPolilinha(fechada: boolean) {
    const s = get()
    if (s.rascunho.length < 2) {
      set(limpar)
      return
    }
    const ent: Polilinha = {
      id: crypto.randomUUID(),
      tipo: 'polilinha',
      pontos: s.rascunho,
      fechada: fechada && s.rascunho.length >= 3,
    }
    mutar((l) => [...l, ent])
    set(limpar)
  }

  /** Fixa um ponto numa ferramenta de vários cliques. */
  function colocarPonto(p: Ponto) {
    const s = get()
    const m = FERRAMENTAS[s.ferramenta].multi
    if (!m) return
    const r = s.rascunho

    if (m.aberto) {
      if (r.length === 0) return set({ rascunho: [p], inicio: p, medida: '' })
      if (distancia(p, r[r.length - 1]) < 0.01) return finalizarPolilinha(false) // clicar no mesmo ponto termina
      if (r.length >= 3 && distancia(p, r[0]) < 0.01) return finalizarPolilinha(true) // clicar no 1º ponto fecha
      return set({ rascunho: [...r, p], inicio: p, medida: '' })
    }

    if (r.length < m.total - 1) return set({ rascunho: [...r, p], inicio: p, medida: '' })
    const ent = m.finalizar(r, p)
    if (ent) mutar((l) => [...l, ent])
    set(limpar)
  }

  const inicial = novoDesenho()

  return {
    desenho: inicial,
    desenhoSalvo: inicial,
    estadoSalvar: 'ok',
    erroSalvar: '',
    modal: null,
    viewport: vistaInicial(600),
    tamanho: { w: 0, h: 0 },

    ferramenta: 'selecionar',
    ortogonal: false,
    snapAtivo: true,

    cursor: null,
    atual: null,
    snap: null,
    inicio: null,
    rascunho: [],
    medida: '',

    selecao: [],
    hover: null,
    arrasto: null,
    caixa: null,

    passado: [],
    futuro: [],
    areaTransferencia: [],

    painelPecas: false,

    definirTamanho: (w, h) => {
      const primeira = get().tamanho.w === 0
      set({ tamanho: { w, h }, ...(primeira ? { viewport: vistaInicial(h) } : {}) })
    },
    panear: (dx, dy) => set((s) => ({ viewport: mover(s.viewport, dx, dy) })),
    zoomEm: (pontoTela, fator) =>
      set((s) => ({ viewport: zoomNoPonto(s.viewport, pontoTela, fator) })),
    enquadrar: () => set((s) => ({ viewport: vistaInicial(s.tamanho.h) })),

    selecionarFerramenta: (f) =>
      set((s) => ({
        ferramenta: f,
        inicio: null,
        rascunho: [],
        medida: '',
        arrasto: null,
        caixa: null,
        hover: null,
        selecao: f === 'selecionar' || f === 'mao' ? s.selecao : [],
      })),
    alternarOrtogonal: () => set((s) => ({ ortogonal: !s.ortogonal })),
    alternarSnap: () => set((s) => ({ snapAtivo: !s.snapAtivo })),

    moverPonteiro: (pontoTela) => {
      const s = get()
      const raw = telaParaMundo(pontoTela, s.viewport)

      if (s.ferramenta === 'selecionar') {
        // Arrastando objetos: o snap ignora os próprios objetos que estão sendo movidos
        if (s.arrasto) {
          const outras = s.desenho.entidades.filter((e) => !s.selecao.includes(e.id))
          const r = calcularSnap(raw, outras, s.viewport, s.snapAtivo)
          const { base } = s.arrasto
          const ponto = s.ortogonal ? ortogonalizar(base, r.ponto) : r.ponto
          set({
            cursor: raw,
            atual: ponto,
            snap: r.tipo ? { ponto: r.ponto, tipo: r.tipo } : null,
            arrasto: { base, delta: { x: ponto.x - base.x, y: ponto.y - base.y } },
          })
          return
        }
        if (s.caixa) {
          set({ cursor: raw, atual: raw, snap: null, caixa: { ...s.caixa, b: raw } })
          return
        }
        const hover = entidadeNoPonto(raw, s.desenho.entidades, TOLERANCIA_PX / s.viewport.zoom)
        const r = calcularSnap(raw, s.desenho.entidades, s.viewport, s.snapAtivo)
        set({ cursor: raw, atual: r.ponto, snap: null, hover })
        return
      }

      if (!FERRAMENTAS[s.ferramenta].desenha) {
        set({ cursor: raw, atual: raw, snap: null })
        return
      }
      const r = calcularSnap(raw, s.desenho.entidades, s.viewport, s.snapAtivo, s.rascunho)
      let ponto = r.ponto
      const comOrto =
        s.ferramenta === 'linha' ||
        s.ferramenta === 'polilinha' ||
        (s.ferramenta === 'cota' && s.rascunho.length === 1)
      if (s.ortogonal && s.inicio && comOrto) ponto = ortogonalizar(s.inicio, ponto)
      set({ cursor: raw, atual: ponto, snap: r.tipo ? { ponto: r.ponto, tipo: r.tipo } : null })
    },
    sairDaArea: () => set({ cursor: null, atual: null, snap: null, hover: null }),

    clicar: () => {
      const s = get()
      const ferr = FERRAMENTAS[s.ferramenta]
      if (!ferr.desenha || !s.atual) return
      if (ferr.multi) return colocarPonto(s.atual)
      if (!s.inicio) set({ inicio: s.atual, medida: '' })
      else concluir(s.atual)
    },

    digitar: (c) => set((s) => ({ medida: s.medida + c })),
    apagarChar: () => set((s) => ({ medida: s.medida.slice(0, -1) })),

    confirmarMedida: () => {
      const s = get()
      if (!s.inicio) return
      const ferr = FERRAMENTAS[s.ferramenta]
      if (ferr.multi) {
        if (!s.medida) {
          // Enter sem medida: a polilinha termina (aberta); nas outras, cancela
          if (ferr.multi.aberto) finalizarPolilinha(false)
          else set(limpar)
          return
        }
        const ponto = ferr.multi.aplicarMedida?.(s.rascunho, s.atual ?? s.inicio, s.medida)
        if (ponto) colocarPonto(ponto)
        else set({ medida: '' })
        return
      }
      if (!s.medida) {
        set({ inicio: null }) // Enter sem medida termina a sequência
        return
      }
      const fim = ferr.aplicarMedida(s.inicio, s.atual ?? s.inicio, s.medida)
      if (fim) concluir(fim)
      else set({ medida: '' })
    },

    cancelar: () => {
      const s = get()
      if (s.inicio || s.medida || s.rascunho.length) set(limpar)
      else set({ selecao: [], arrasto: null, caixa: null })
    },

    fecharPolilinha: () => {
      const s = get()
      if (s.ferramenta === 'polilinha' && s.rascunho.length >= 3) finalizarPolilinha(true)
    },

    definirEscala: (escala) => set((s) => ({ desenho: { ...s.desenho, escala } })),
    definirFolha: (folha) => set((s) => ({ desenho: { ...s.desenho, folha } })),

    /** Cria cotas automáticas para os objetos selecionados (linha, retângulo, polilinha, círculo). */
    definir3d: (ids, v) =>
      mutar((l) =>
        l.map((e) => {
          if (!ids.includes(e.id) || e.tipo === 'cota' || e.peca) return e
          const n = { ...e }
          if (v.altura !== undefined) {
            if (v.altura > 0) n.altura3d = v.altura
            else delete n.altura3d
          }
          if (v.elev !== undefined) {
            if (v.elev !== 0) n.elev3d = v.elev
            else delete n.elev3d
          }
          return n
        }),
      ),

    cotarSelecao: () => {
      const s = get()
      const alvos = s.desenho.entidades.filter((e) => s.selecao.includes(e.id))
      const novas = cotasAutomaticas(alvos, s.desenho.escala)
      if (novas.length) mutar((l) => [...l, ...novas])
    },

    alternarPainelPecas: () => set((s) => ({ painelPecas: !s.painelPecas })),

    enquadrarTudo: () =>
      set((s) => ({ viewport: vistaParaEntidades(s.desenho.entidades, s.tamanho.w, s.tamanho.h) })),

    /** Abre um projeto (já gravado): zera seleção e histórico e enquadra o desenho. */
    abrirDesenho: (d) =>
      set((s) => ({
        desenho: d,
        desenhoSalvo: d,
        estadoSalvar: 'ok',
        erroSalvar: '',
        selecao: [],
        hover: null,
        arrasto: null,
        caixa: null,
        passado: [],
        futuro: [],
        inicio: null,
        rascunho: [],
        medida: '',
        viewport: vistaParaEntidades(d.entidades, s.tamanho.w, s.tamanho.h),
      })),

    novoProjeto: () => get().abrirDesenho(novoDesenho()),

    atualizarDados: (dados) => set((s) => ({ desenho: { ...s.desenho, ...dados } })),

    abrirModal: (modal) => set({ modal }),

    /** Insere uma peça do catálogo no centro da área visível e a deixa selecionada. */
    inserirPeca: (nome, todos, cotar, criterio = []) => {
      const s = get()
      // Sem "inserir com cotas", as cotas que a própria peça traz (corte, por exemplo) também ficam de fora
      const itens = cotar ? todos : todos.filter((i) => i.e.tipo !== 'cota')
      if (itens.length === 0) return
      // Um grupo para a peça e um para cada peça separada que ela traz (saia, espelho...)
      const grupos = new Map<string, GrupoPeca>()
      const metas = new Map<string, NonNullable<GrupoPeca['tridi']>>()
      for (const i of itens) if (i.meta) metas.set(i.grupo ?? '', i.meta)
      const grupoDe = (sub?: string, nomeSub?: string): GrupoPeca => {
        const chave = sub ?? ''
        let g = grupos.get(chave)
        if (!g) {
          const parte = nomeSub ?? sub
          const meta = metas.get(chave)
          g = { id: crypto.randomUUID(), nome: parte ? `${nome} - ${parte}` : nome, ...(criterio.length ? { criterio } : {}), ...(meta ? { tridi: meta } : {}) }
          grupos.set(chave, g)
        }
        return g
      }

      // Tamanho total da peça
      const lim = itens.map((i) => limitesDe(i.e))
      const minX = Math.min(...lim.map((l) => l.minX))
      const minY = Math.min(...lim.map((l) => l.minY))
      const larg = Math.max(...lim.map((l) => l.maxX)) - minX
      const alt = Math.max(...lim.map((l) => l.maxY)) - minY

      // Se a peça não cabe na área visível, ajusta o zoom para enquadrá-la
      let viewport = s.viewport
      // O painel de propriedades vai aparecer ao selecionar a peça e tirar espaço da área de desenho
      const w = s.tamanho.w - (s.selecao.length === 0 ? LARGURA_PROPRIEDADES : 0)
      const h = s.tamanho.h
      if (w > 0 && h > 0 && (larg * viewport.zoom > w * 0.75 || alt * viewport.zoom > h * 0.75)) {
        const zoom = Math.min((w * 0.6) / larg, (h * 0.6) / alt)
        viewport = { zoom, offsetX: w / 2 - (larg / 2) * zoom, offsetY: h / 2 + (alt / 2) * zoom }
      }

      // Centraliza no meio da tela, com o canto em um ponto da grade
      const centro = telaParaMundo({ x: w / 2, y: h / 2 }, viewport)
      const passo = passosDaGrade(viewport.zoom).menor
      const dx = Math.round((centro.x - larg / 2) / passo) * passo - minX
      const dy = Math.round((centro.y - alt / 2) / passo) * passo - minY

      const novas: Entidade[] = itens.map((i) => ({
        ...transladar(i.e, dx, dy),
        id: crypto.randomUUID(),
        peca: grupoDe(i.grupo, i.grupoNome),
      }))
      const cotas = cotar
        ? [...grupos.values()].flatMap((g) =>
            cotasAutomaticas(
              novas.filter((n, i) => itens[i].cotar && n.peca === g),
              s.desenho.escala,
            ).map((c) => ({ ...c, peca: g })),
          )
        : []

      mutar((l) => [...l, ...novas, ...cotas])
      set({
        viewport,
        ferramenta: 'selecionar',
        inicio: null,
        rascunho: [],
        medida: '',
        selecao: [...novas, ...cotas].map((e) => e.id),
      })
    },

    alternarZonaMolhada: (id) =>
      mutar((l) =>
        l.map((e) => {
          if (e.id !== id) return e
          if (e.tipo !== 'retangulo' && !(e.tipo === 'polilinha' && e.fechada)) return e
          if (e.zona) {
            const { zona: _z, ...resto } = e
            return resto as Entidade
          }
          return { ...e, zona: 'molhada' }
        }),
      ),

    definirCriterio: (grupoId, criterio) =>
      mutar((l) =>
        l.map((e) => {
          if (e.peca?.id !== grupoId) return e
          const { criterio: _antigo, ...resto } = e.peca
          return { ...e, peca: criterio.length ? { ...resto, criterio } : resto }
        }),
      ),

    selecionarPeca: (grupoId) =>
      set((s) => ({
        selecao: s.desenho.entidades.filter((e) => e.peca?.id === grupoId).map((e) => e.id),
      })),

    // ---------- Seleção e edição ----------

    pressionarSelecao: (soma) => {
      const s = get()
      if (!s.cursor || !s.atual) return
      const alvo = entidadeNoPonto(s.cursor, s.desenho.entidades, TOLERANCIA_PX / s.viewport.zoom)
      if (alvo) {
        if (soma) {
          set({
            selecao: s.selecao.includes(alvo)
              ? s.selecao.filter((id) => id !== alvo)
              : [...s.selecao, alvo],
          })
          return
        }
        set({
          selecao: s.selecao.includes(alvo) ? s.selecao : [alvo],
          arrasto: { base: s.atual, delta: { x: 0, y: 0 } },
        })
      } else {
        set({
          caixa: { a: s.cursor, b: s.cursor, soma },
          selecao: soma ? s.selecao : [],
        })
      }
    },

    soltarSelecao: () => {
      const s = get()
      if (s.arrasto) {
        const { x, y } = s.arrasto.delta
        if (Math.abs(x) > 1e-9 || Math.abs(y) > 1e-9) {
          mutar((l) => l.map((e) => (s.selecao.includes(e.id) ? transladar(e, x, y) : e)))
        }
        set({ arrasto: null })
        return
      }
      if (s.caixa) {
        const { a, b, soma } = s.caixa
        const pequena = Math.hypot(b.x - a.x, b.y - a.y) * s.viewport.zoom < 4
        if (!pequena) {
          const caixa = caixaDe(a, b)
          const janela = b.x >= a.x // esquerda → direita: janela; direita → esquerda: cruzamento
          const ids = s.desenho.entidades
            .filter((e) => (janela ? dentroDaCaixa(e, caixa) : tocaCaixa(e, caixa)))
            .map((e) => e.id)
          set({ selecao: soma ? Array.from(new Set([...s.selecao, ...ids])) : ids })
        }
        set({ caixa: null })
      }
    },

    selecionarTudo: () => set((s) => ({ selecao: s.desenho.entidades.map((e) => e.id) })),

    apagarSelecao: () => {
      const s = get()
      if (s.selecao.length === 0) return
      mutar((l) => l.filter((e) => !s.selecao.includes(e.id)))
      set({ selecao: [], hover: null })
    },

    moverSelecao: (dx, dy) => {
      const s = get()
      if (s.selecao.length === 0 || (dx === 0 && dy === 0)) return
      mutar((l) => l.map((e) => (s.selecao.includes(e.id) ? transladar(e, dx, dy) : e)))
    },

    copiar: () => {
      const s = get()
      const sel = s.desenho.entidades.filter((e) => s.selecao.includes(e.id))
      if (sel.length) set({ areaTransferencia: sel })
    },

    colar: () => {
      const s = get()
      if (s.areaTransferencia.length === 0) return
      // Cada peça copiada ganha um grupo novo (senão a cópia se misturaria com a original)
      const grupos = new Map<string, GrupoPeca>()
      const novas: Entidade[] = s.areaTransferencia.map((e) => {
        let peca = e.peca
        if (peca) {
          if (!grupos.has(peca.id)) grupos.set(peca.id, { ...peca, id: crypto.randomUUID() }) // leva junto critério, saia, borda e dados do 3D
          peca = grupos.get(peca.id)
        }
        return { ...transladar(e, DESLOCAMENTO_COLAR, -DESLOCAMENTO_COLAR), id: crypto.randomUUID(), peca }
      })
      mutar((l) => [...l, ...novas])
      // A próxima colagem continua em cascata a partir destas cópias
      set({ areaTransferencia: novas, selecao: novas.map((e) => e.id) })
    },

    duplicar: () => {
      get().copiar()
      get().colar()
    },

    atualizarEntidade: (id, nova) => mutar((l) => l.map((e) => (e.id === id ? nova : e))),

    desfazer: () => {
      const s = get()
      if (s.passado.length === 0) return
      const anterior = s.passado[s.passado.length - 1]
      const ids = new Set(anterior.map((e) => e.id))
      set({
        passado: s.passado.slice(0, -1),
        futuro: [s.desenho.entidades, ...s.futuro],
        desenho: { ...s.desenho, entidades: anterior },
        selecao: s.selecao.filter((id) => ids.has(id)),
        inicio: null,
        rascunho: [],
        medida: '',
        hover: null,
      })
    },

    refazer: () => {
      const s = get()
      if (s.futuro.length === 0) return
      const proximo = s.futuro[0]
      const ids = new Set(proximo.map((e) => e.id))
      set({
        passado: [...s.passado, s.desenho.entidades],
        futuro: s.futuro.slice(1),
        desenho: { ...s.desenho, entidades: proximo },
        selecao: s.selecao.filter((id) => ids.has(id)),
        inicio: null,
        rascunho: [],
        medida: '',
        hover: null,
      })
    },
  }
})
