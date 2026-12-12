import type { Desenho } from '../types'
import { montarFolha, type TamanhoFolha } from './folha'
import { listaDePecas, fmtM2 } from './pecas'
import { folhaParaSvg } from './svg'

export function nomeBase(d: Desenho): string {
  const partes = [d.pedido && `pedido-${d.pedido}`, d.cliente, d.nome].filter(Boolean).join('-') || 'desenho'
  return (
    partes
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'desenho'
  )
}

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** PNG da folha (300 dpi por padrão; limitado para não estourar a memória). */
export async function gerarPng(d: Desenho, tam: TamanhoFolha, dpi = 300): Promise<Blob> {
  const f = montarFolha(d, tam)
  const px = (mm: number) => Math.round((mm / 25.4) * dpi)
  const svg = folhaParaSvg(f)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = px(f.w)
    c.height = px(f.h)
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Não foi possível criar a imagem.')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob>((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Falha ao gerar o PNG.'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function baixarPng(d: Desenho, tam: TamanhoFolha) {
  baixar(await gerarPng(d, tam), `${nomeBase(d)}.png`)
}

/** Lista de peças em CSV (separador ";" e BOM, para abrir direto no Excel em português). */
export function csvDePecas(d: Desenho): string {
  const l = listaDePecas(d)
  const q = (s: string | number) => {
    let t = String(s)
    if (/^[=+\-@]/.test(t)) t = "'" + t // evita fórmulas ao abrir no Excel
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const linhas = [
    ['Pedido', 'Cliente', 'Marmoraria', 'Material', 'Peça', 'Comprimento (mm)', 'Largura (mm)', 'Quantidade', 'Recortes', 'Área unitária (m²)', 'Área total (m²)', 'Área molhada (m²)', 'Área seca (m²)', 'Acabamento da borda', 'A critério do marmorista'],
    ...l.itens.map((i) => [
      d.pedido,
      d.cliente,
      d.marmoraria,
      d.material,
      i.nome,
      i.comprimento,
      i.largura,
      i.quantidade,
      i.recortes,
      fmtM2(i.area),
      fmtM2(i.area * i.quantidade),
      fmtM2(i.areaMolhada * i.quantidade),
      fmtM2(i.areaSeca * i.quantidade),
      i.acabamento,
      i.criterio.join('; '),
    ]),
  ]
  return '﻿' + linhas.map((r) => r.map(q).join(';')).join('\r\n') + '\r\n'
}

export function baixarCsv(d: Desenho) {
  baixar(new Blob([csvDePecas(d)], { type: 'text/csv;charset=utf-8' }), `${nomeBase(d)}-pecas.csv`)
}

export async function baixarPdf(d: Desenho, tam: TamanhoFolha) {
  const { gerarPdf } = await import('./pdf') // carrega o jsPDF só quando precisa
  baixar(await gerarPdf(d, tam), `${nomeBase(d)}.pdf`)
}
