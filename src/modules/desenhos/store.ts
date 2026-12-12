import { create } from 'zustand'
import { novoDesenho, type Desenho, type Ponto } from './types'
import { mover, zoomNoPonto, type Viewport } from './engine/viewport'

type Estado = {
  desenho: Desenho
  viewport: Viewport
  /** Posição do mouse em mm (null quando fora da área de desenho) */
  cursor: Ponto | null
  /** Tamanho da área de desenho em px */
  tamanho: { w: number; h: number }

  definirTamanho: (w: number, h: number) => void
  definirViewport: (v: Viewport) => void
  panear: (dx: number, dy: number) => void
  zoomEm: (pontoTela: Ponto, fator: number) => void
  enquadrar: () => void
  definirCursor: (p: Ponto | null) => void
}

const ZOOM_INICIAL = 0.2 // 1 m = 200 px
const MARGEM = 60

function vistaInicial(h: number): Viewport {
  return { zoom: ZOOM_INICIAL, offsetX: MARGEM, offsetY: h - MARGEM }
}

export const useDesenhoStore = create<Estado>()((set, get) => ({
  desenho: novoDesenho(),
  viewport: vistaInicial(600),
  cursor: null,
  tamanho: { w: 0, h: 0 },

  definirTamanho: (w, h) => {
    const primeira = get().tamanho.w === 0
    set({
      tamanho: { w, h },
      ...(primeira ? { viewport: vistaInicial(h) } : {}),
    })
  },
  definirViewport: (viewport) => set({ viewport }),
  panear: (dx, dy) => set((s) => ({ viewport: mover(s.viewport, dx, dy) })),
  zoomEm: (pontoTela, fator) =>
    set((s) => ({ viewport: zoomNoPonto(s.viewport, pontoTela, fator) })),
  enquadrar: () => set((s) => ({ viewport: vistaInicial(s.tamanho.h) })),
  definirCursor: (cursor) => set({ cursor }),
}))
