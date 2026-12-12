import type { Ponto } from '../types'

/**
 * Viewport: liga o mundo (mm, Y para cima) à tela (px, Y para baixo).
 * - zoom: pixels por milímetro
 * - offsetX/offsetY: posição, em px, do ponto (0,0) do mundo na tela
 */
export type Viewport = {
  zoom: number
  offsetX: number
  offsetY: number
}

export const ZOOM_MIN = 0.01
export const ZOOM_MAX = 40
/** Aproximação de 1 mm em pixels numa tela a 96 dpi (tamanho real) */
export const PX_POR_MM = 96 / 25.4

export function mundoParaTela(p: Ponto, v: Viewport): Ponto {
  return {
    x: p.x * v.zoom + v.offsetX,
    y: v.offsetY - p.y * v.zoom,
  }
}

export function telaParaMundo(p: Ponto, v: Viewport): Ponto {
  return {
    x: (p.x - v.offsetX) / v.zoom,
    y: (v.offsetY - p.y) / v.zoom,
  }
}

/** Muda o zoom mantendo o ponto do mundo sob o mouse no mesmo lugar da tela. */
export function zoomNoPonto(v: Viewport, pontoTela: Ponto, fator: number): Viewport {
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * fator))
  const mundo = telaParaMundo(pontoTela, v)
  return {
    zoom,
    offsetX: pontoTela.x - mundo.x * zoom,
    offsetY: pontoTela.y + mundo.y * zoom,
  }
}

/** Desloca a vista (pan) por dx, dy pixels. */
export function mover(v: Viewport, dx: number, dy: number): Viewport {
  return { ...v, offsetX: v.offsetX + dx, offsetY: v.offsetY + dy }
}
