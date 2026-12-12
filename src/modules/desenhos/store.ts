import { create } from 'zustand'
import { novoDesenho, type Desenho, type Entidade, type Ponto } from './types'
import { mover, telaParaMundo, zoomNoPonto, type Viewport } from './engine/viewport'
import { calcularSnap, type TipoSnap } from './engine/snap'
import { ortogonalizar } from './engine/geometry'
import { FERRAMENTAS, type FerramentaId } from './tools/ferramentas'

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
}

const ZOOM_INICIAL = 0.2 // 1 m = 200 px
const MARGEM = 60

function vistaInicial(h: number): Viewport {
  return { zoom: ZOOM_INICIAL, offsetX: MARGEM, offsetY: h - MARGEM }
}

export const useDesenhoStore = create<Estado>()((set, get) => {
  /** Cria a entidade com o ponto final `fim` e prepara o próximo passo. */
  function concluir(fim: Ponto) {
    const s = get()
    if (!s.inicio) return
    const ferr = FERRAMENTAS[s.ferramenta]
    const ent: Entidade | null = ferr.criar(s.inicio, fim)
    set({
      desenho: ent ? { ...s.desenho, entidades: [...s.desenho.entidades, ent] } : s.desenho,
      inicio: ent && ferr.encadeia ? fim : null,
      medida: '',
    })
  }

  return {
    desenho: novoDesenho(),
    viewport: vistaInicial(600),
    tamanho: { w: 0, h: 0 },

    ferramenta: 'linha',
    ortogonal: false,
    snapAtivo: true,

    cursor: null,
    atual: null,
    snap: null,
    inicio: null,
    medida: '',

    definirTamanho: (w, h) => {
      const primeira = get().tamanho.w === 0
      set({ tamanho: { w, h }, ...(primeira ? { viewport: vistaInicial(h) } : {}) })
    },
    panear: (dx, dy) => set((s) => ({ viewport: mover(s.viewport, dx, dy) })),
    zoomEm: (pontoTela, fator) =>
      set((s) => ({ viewport: zoomNoPonto(s.viewport, pontoTela, fator) })),
    enquadrar: () => set((s) => ({ viewport: vistaInicial(s.tamanho.h) })),

    selecionarFerramenta: (f) => set({ ferramenta: f, inicio: null, medida: '' }),
    alternarOrtogonal: () => set((s) => ({ ortogonal: !s.ortogonal })),
    alternarSnap: () => set((s) => ({ snapAtivo: !s.snapAtivo })),

    moverPonteiro: (pontoTela) => {
      const s = get()
      const raw = telaParaMundo(pontoTela, s.viewport)
      if (!FERRAMENTAS[s.ferramenta].desenha) {
        set({ cursor: raw, atual: raw, snap: null })
        return
      }
      const r = calcularSnap(raw, s.desenho.entidades, s.viewport, s.snapAtivo)
      let ponto = r.ponto
      if (s.ortogonal && s.inicio && s.ferramenta === 'linha') ponto = ortogonalizar(s.inicio, ponto)
      set({ cursor: raw, atual: ponto, snap: r.tipo ? { ponto: r.ponto, tipo: r.tipo } : null })
    },
    sairDaArea: () => set({ cursor: null, atual: null, snap: null }),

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

    cancelar: () => set({ inicio: null, medida: '' }),
  }
})
