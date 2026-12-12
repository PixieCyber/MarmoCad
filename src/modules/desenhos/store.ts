import { create } from 'zustand'
import { novoDesenho, type Desenho, type Entidade, type Ponto } from './types'
import { mover, telaParaMundo, zoomNoPonto, type Viewport } from './engine/viewport'
import { calcularSnap, type TipoSnap } from './engine/snap'
import { caixaDe, ortogonalizar } from './engine/geometry'
import { dentroDaCaixa, entidadeNoPonto, tocaCaixa, transladar } from './engine/selecao'
import { FERRAMENTAS, type FerramentaId } from './tools/ferramentas'

type Caixa = { a: Ponto; b: Ponto; soma: boolean }
type Arrasto = { base: Ponto; delta: Ponto }

type Estado = {
  desenho: Desenho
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

function vistaInicial(h: number): Viewport {
  return { zoom: ZOOM_INICIAL, offsetX: MARGEM, offsetY: h - MARGEM }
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

  return {
    desenho: novoDesenho(),
    viewport: vistaInicial(600),
    tamanho: { w: 0, h: 0 },

    ferramenta: 'selecionar',
    ortogonal: false,
    snapAtivo: true,

    cursor: null,
    atual: null,
    snap: null,
    inicio: null,
    medida: '',

    selecao: [],
    hover: null,
    arrasto: null,
    caixa: null,

    passado: [],
    futuro: [],
    areaTransferencia: [],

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
      const r = calcularSnap(raw, s.desenho.entidades, s.viewport, s.snapAtivo)
      let ponto = r.ponto
      if (s.ortogonal && s.inicio && s.ferramenta === 'linha') ponto = ortogonalizar(s.inicio, ponto)
      set({ cursor: raw, atual: ponto, snap: r.tipo ? { ponto: r.ponto, tipo: r.tipo } : null })
    },
    sairDaArea: () => set({ cursor: null, atual: null, snap: null, hover: null }),

    clicar: () => {
      const s = get()
      const ferr = FERRAMENTAS[s.ferramenta]
      if (!ferr.desenha || !s.atual) return
      if (!s.inicio) set({ inicio: s.atual, medida: '' })
      else concluir(s.atual)
    },

    digitar: (c) => set((s) => ({ medida: s.medida + c })),
    apagarChar: () => set((s) => ({ medida: s.medida.slice(0, -1) })),

    confirmarMedida: () => {
      const s = get()
      if (!s.inicio) return
      if (!s.medida) {
        set({ inicio: null }) // Enter sem medida termina a sequência
        return
      }
      const ferr = FERRAMENTAS[s.ferramenta]
      const fim = ferr.aplicarMedida(s.inicio, s.atual ?? s.inicio, s.medida)
      if (fim) concluir(fim)
      else set({ medida: '' })
    },

    cancelar: () => {
      const s = get()
      if (s.inicio || s.medida) set({ inicio: null, medida: '' })
      else set({ selecao: [], arrasto: null, caixa: null })
    },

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
      const novas: Entidade[] = s.areaTransferencia.map((e) => ({
        ...transladar(e, DESLOCAMENTO_COLAR, -DESLOCAMENTO_COLAR),
        id: crypto.randomUUID(),
      }))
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
        medida: '',
        hover: null,
      })
    },
  }
})
