import { jsPDF } from 'jspdf'
import type { Desenho } from '../types'
import { caber, montarFolha, type TamanhoFolha } from './folha'
import { fmtM2, listaDePecas } from './pecas'
import { modeloDoDesenho, temPecas3D } from '../engine/modelo3d'

const hex = (cor: string): [number, number, number] => {
  const n = parseInt(cor.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const PT_POR_MM = 72 / 25.4

/** PDF vetorial: página 1 = desenho com legenda; página 2+ = lista de materiais/peças. */
export async function gerarPdf(d: Desenho, tam: TamanhoFolha): Promise<Blob> {
  const f = montarFolha(d, tam)
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: tam.toLowerCase(), compress: true })
  pdf.setProperties({ title: d.nome, subject: `Pedido ${d.pedido}`, author: d.marmoraria, creator: 'MarmoCAD' })

  for (const p of f.prims) {
    const [r, g, b] = hex(p.cor)
    pdf.setDrawColor(r, g, b)
    pdf.setFillColor(r, g, b)
    pdf.setTextColor(r, g, b)
    switch (p.t) {
      case 'linha':
        pdf.setLineWidth(p.w)
        pdf.line(p.a.x, p.a.y, p.b.x, p.b.y)
        break
      case 'poli': {
        if (p.pts.length < 2) break
        pdf.setLineWidth(p.w || 0.01)
        const [first, ...rest] = p.pts
        const passos = rest.map((q, i) => [q.x - (i === 0 ? first.x : rest[i - 1].x), q.y - (i === 0 ? first.y : rest[i - 1].y)])
        pdf.lines(passos, first.x, first.y, [1, 1], p.preencher ? 'F' : 'S', p.fechada)
        break
      }
      case 'circ':
        pdf.setLineWidth(p.w)
        pdf.circle(p.c.x, p.c.y, p.r, 'S')
        break
      case 'texto':
        pdf.setFont('helvetica', p.negrito ? 'bold' : 'normal')
        pdf.setFontSize(p.h * PT_POR_MM)
        pdf.text(p.txt, p.p.x, p.p.y, { align: p.align, angle: p.angulo ?? 0 })
        break
    }
  }

  // ---- vista 3D (só quando há peças e o navegador tem WebGL) ----
  const modelo = modeloDoDesenho(d)
  if (temPecas3D(modelo)) {
    try {
      const { imagemEscalada } = await import('../engine/cena3d')
      const largura = f.w - 30
      const altura = f.h - 50
      const r = await imagemEscalada(modelo, largura, altura)
      if (r) {
        pdf.addPage(tam.toLowerCase(), 'landscape')
        pdf.setFont('helvetica', 'bold')
        pdf.setFontSize(6 * PT_POR_MM)
        pdf.setTextColor(17, 17, 17)
        pdf.text('Vista 3D', 15, 19)
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(3.6 * PT_POR_MM)
        pdf.text(`Escala 1:${r.escala}`, f.w - 15, 19, { align: 'right' })
        pdf.addImage(r.img, 'PNG', 15, 24, largura, altura)
        pdf.setFontSize(3.2 * PT_POR_MM)
        pdf.text('Vista ortográfica (sem perspectiva). Na vista isométrica os comprimentos são aparentes: valem as cotas. Em azul, a área molhada.', 15, f.h - 12)
      }
    } catch {
      // sem 3D: o PDF sai só com o desenho e a lista
    }
  }

  // ---- lista de materiais e peças ----
  const lista = listaDePecas(d)
  pdf.addPage(tam.toLowerCase(), 'landscape')
  const W = f.w
  const H = f.h
  const M = 15
  let y = M + 4
  const txt = (s: string, x: number, tamMm: number, negrito = false, align: 'left' | 'right' = 'left') => {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal')
    pdf.setFontSize(tamMm * PT_POR_MM)
    pdf.setTextColor(17, 17, 17)
    pdf.text(s, x, y, { align })
  }

  txt('Lista de materiais e peças', M, 6, true)
  y += 7
  const campos: [string, string][] = [
    ['Marmoraria', d.marmoraria],
    ['Cliente', d.cliente],
    ['Pedido', d.pedido],
    ['Projeto', d.nome],
    ['Material', d.material],
  ]
  for (const [k, v] of campos) {
    txt(`${k}: `, M, 3.8, true)
    txt(caber(v || '-', 3.8, W - 2 * M - 30), M + 24, 3.8)
    y += 5.5
  }
  if (d.observacoes.trim()) {
    txt('Observações:', M, 3.8, true)
    y += 5
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(3.8 * PT_POR_MM)
    for (const l of pdf.splitTextToSize(d.observacoes.trim(), W - 2 * M).slice(0, 12) as string[]) {
      txt(l, M, 3.8)
      y += 4.8
    }
  }
  y += 4

  const D = W - M // borda direita
  const comZona = lista.areaMolhadaTotal > 0
  const cols = comZona
    ? [
        { t: 'Nº', x: M, a: 'left' as const },
        { t: 'Peça', x: M + 12, a: 'left' as const },
        { t: 'Compr. (mm)', x: D - 138, a: 'right' as const },
        { t: 'Larg. (mm)', x: D - 112, a: 'right' as const },
        { t: 'Qtd', x: D - 96, a: 'right' as const },
        { t: 'Recortes', x: D - 80, a: 'right' as const },
        { t: 'Molhada (m²)', x: D - 52, a: 'right' as const },
        { t: 'Seca (m²)', x: D - 28, a: 'right' as const },
        { t: 'Total (m²)', x: D, a: 'right' as const },
      ]
    : [
        { t: 'Nº', x: M, a: 'left' as const },
        { t: 'Peça', x: M + 12, a: 'left' as const },
        { t: 'Comprimento (mm)', x: D - 100, a: 'right' as const },
        { t: 'Largura (mm)', x: D - 70, a: 'right' as const },
        { t: 'Qtd', x: D - 50, a: 'right' as const },
        { t: 'Recortes', x: D - 32, a: 'right' as const },
        { t: 'Área total (m²)', x: D, a: 'right' as const },
      ]

  const cabecalho = () => {
    pdf.setDrawColor(17, 17, 17)
    pdf.setLineWidth(0.4)
    pdf.line(M, y - 5, W - M, y - 5)
    cols.forEach((c) => txt(c.t, c.x, 3.4, true, c.a))
    y += 2
    pdf.line(M, y, W - M, y)
    y += 5.5
  }
  cabecalho()

  if (lista.itens.length === 0) {
    txt('Nenhuma peça fechada encontrada (retângulos, polígonos ou peças do catálogo).', M, 3.8)
    y += 6
  }
  lista.itens.forEach((it, i) => {
    if (y > H - M - (it.criterio.length || it.acabamento ? 24 : 14)) {
      pdf.addPage(tam.toLowerCase(), 'landscape')
      y = M + 6
      cabecalho()
    }
    const v = [
      String(i + 1),
      caber(it.nome, 3.8, W - 2 * M - (comZona ? 170 : 125)),
      String(it.comprimento),
      String(it.largura),
      String(it.quantidade),
      String(it.recortes),
      ...(comZona ? [fmtM2(it.areaMolhada * it.quantidade), fmtM2(it.areaSeca * it.quantidade)] : []),
      fmtM2(it.area * it.quantidade),
    ]
    cols.forEach((c, j) => txt(v[j], c.x, 3.8, false, c.a))
    y += 5.8
    if (it.acabamento) {
      txt(caber(`Borda: ${it.acabamento}`, 3.2, W - 2 * M - 14), M + 12, 3.2)
      y += 5
    }
    if (it.criterio.length) {
      txt(caber(`A critério do marmorista: ${it.criterio.join('; ')}`, 3.2, W - 2 * M - 14), M + 12, 3.2)
      y += 5
    }
  })
  pdf.setLineWidth(0.4)
  pdf.line(M, y - 3, W - M, y - 3)
  y += 2
  txt(`Total: ${lista.totalPecas} peça(s)`, M, 3.8, true)
  txt(`${fmtM2(lista.areaTotal)} m²`, W - M, 3.8, true, 'right')
  if (comZona) {
    y += 5.5
    txt(`Área molhada: ${fmtM2(lista.areaMolhadaTotal)} m²   |   Área seca: ${fmtM2(lista.areaSecaTotal)} m²`, W - M, 3.8, true, 'right')
  }

  return pdf.output('blob')
}
