import type { Folha } from './folha'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const n = (v: number) => +v.toFixed(3)

/** Folha como SVG em milímetros (pré-visualização e base do PNG). */
export function folhaParaSvg(f: Folha): string {
  const corpo = f.prims
    .map((p) => {
      switch (p.t) {
        case 'linha':
          return `<line x1="${n(p.a.x)}" y1="${n(p.a.y)}" x2="${n(p.b.x)}" y2="${n(p.b.y)}" stroke="${p.cor}" stroke-width="${n(p.w)}"/>`
        case 'poli': {
          const pts = p.pts.map((q) => `${n(q.x)},${n(q.y)}`).join(' ')
          const fill = p.preencher ?? 'none'
          const lw = p.w > 0 ? ` stroke="${p.cor}" stroke-width="${n(p.w)}" stroke-linejoin="round"` : ''
          return p.fechada
            ? `<polygon points="${pts}" fill="${fill}"${lw}/>`
            : `<polyline points="${pts}" fill="none"${lw}/>`
        }
        case 'circ':
          return `<circle cx="${n(p.c.x)}" cy="${n(p.c.y)}" r="${n(p.r)}" fill="none" stroke="${p.cor}" stroke-width="${n(p.w)}"/>`
        case 'texto': {
          const anchor = p.align === 'center' ? 'middle' : p.align === 'right' ? 'end' : 'start'
          const rot = p.angulo ? ` transform="rotate(${n(-p.angulo)} ${n(p.p.x)} ${n(p.p.y)})"` : ''
          return `<text x="${n(p.p.x)}" y="${n(p.p.y)}" font-size="${n(p.h)}" text-anchor="${anchor}" fill="${p.cor}" font-family="Helvetica, Arial, sans-serif"${p.negrito ? ' font-weight="bold"' : ''}${rot}>${esc(p.txt)}</text>`
        }
      }
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.w} ${f.h}" width="${f.w}mm" height="${f.h}mm"><rect width="${f.w}" height="${f.h}" fill="#fff"/>${corpo}</svg>`
}
