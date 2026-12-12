import { useMemo, useState } from 'react'
import { useDesenhoStore } from '../store'
import { Modal } from './Modal'
import { ESCALAS_EXPORTAR, montarFolha, type TamanhoFolha } from '../exportar/folha'
import { folhaParaSvg } from '../exportar/svg'
import { listaDePecas, fmtM2 } from '../exportar/pecas'
import { useHost } from '../integracao/host'
import { baixarCsv, baixarPdf, baixarPng } from '../exportar/arquivos'

const botao =
  'rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300'
const selecao = 'rounded border border-slate-300 bg-white px-2 py-1 text-sm'

/** Exportar: PDF, PNG e lista de peças, com pré-visualização da folha. */
export function ModalExportar() {
  const aberto = useDesenhoStore((s) => s.modal === 'exportar')
  const d = useDesenhoStore((s) => s.desenho)
  const abrirModal = useDesenhoStore((s) => s.abrirModal)
  const definirEscala = useDesenhoStore((s) => s.definirEscala)
  const definirFolha = useDesenhoStore((s) => s.definirFolha)
  const removerDuplicadas = useDesenhoStore((s) => s.removerDuplicadas)

  const host = useHost()
  const tam: TamanhoFolha = d.folha === 'A3' ? 'A3' : 'A4'
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState('')

  const folha = useMemo(() => (aberto ? montarFolha(d, tam) : null), [aberto, d, tam])
  const svg = useMemo(() => (folha ? folhaParaSvg(folha) : ''), [folha])
  const lista = useMemo(() => (aberto ? listaDePecas(d) : null), [aberto, d])
  if (!aberto || !folha || !lista) return null

  const bloqueado = folha.vazio || !folha.cabe

  async function rodar(nome: string, acao: () => Promise<void> | void) {
    setErro('')
    setOcupado(nome)
    try {
      await acao()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível exportar.')
    } finally {
      setOcupado(null)
    }
  }

  const escalas = ESCALAS_EXPORTAR.includes(d.escala) ? ESCALAS_EXPORTAR : [...ESCALAS_EXPORTAR, d.escala].sort((a, b) => a - b)

  return (
    <Modal titulo="Exportar" aoFechar={() => abrirModal(null)} largura="max-w-3xl">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            Folha
            <select className={selecao} value={tam} onChange={(e) => definirFolha(e.target.value as TamanhoFolha)}>
              <option value="A4">A4 (297 × 210)</option>
              <option value="A3">A3 (420 × 297)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            Escala 1:
            <select className={selecao} value={d.escala} onChange={(e) => definirEscala(Number(e.target.value))}>
              {escalas.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="text-xs text-slate-500">
            {lista.totalPecas} peça(s) · {fmtM2(lista.areaTotal)} m²
            {lista.areaMolhadaTotal > 0 && ` (molhada ${fmtM2(lista.areaMolhadaTotal)} · seca ${fmtM2(lista.areaSecaTotal)})`}
          </span>
        </div>

        {lista.avisos.map((a) => (
          <p key={a.tipo} role="alert" className="flex flex-wrap items-center gap-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
            ⚠ {a.texto}
            {a.corrigivel && (
              <button className="rounded border border-amber-300 bg-white px-2 py-0.5 text-xs font-semibold hover:bg-amber-100" onClick={removerDuplicadas}>
                Remover repetidas
              </button>
            )}
          </p>
        ))}
        {folha.vazio && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">O desenho está vazio. Desenhe algo para exportar.</p>}
        {!folha.vazio && !folha.cabe && (
          <p className="flex flex-wrap items-center gap-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
            O desenho não cabe na folha {tam} na escala 1:{d.escala}.
            {folha.escalaSugerida ? (
              <button
                className="rounded border border-amber-300 bg-white px-2 py-0.5 text-xs font-semibold hover:bg-amber-100"
                onClick={() => definirEscala(folha.escalaSugerida!)}
              >
                Usar 1:{folha.escalaSugerida}
              </button>
            ) : (
              ' Tente a folha A3.'
            )}
          </p>
        )}
        {erro && <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}

        <div
          className="overflow-hidden rounded border border-slate-300 bg-white shadow-inner [&>svg]:h-auto [&>svg]:w-full"
          aria-label="Pré-visualização da folha"
          dangerouslySetInnerHTML={{ __html: svg }}
        />

        <div className="flex flex-wrap gap-2">
          <button className={botao} disabled={bloqueado || !!ocupado} onClick={() => rodar('pdf', () => baixarPdf(d, tam))}>
            {ocupado === 'pdf' ? 'Gerando…' : 'Baixar PDF'}
          </button>
          <button className={botao} disabled={bloqueado || !!ocupado} onClick={() => rodar('png', () => baixarPng(d, tam))}>
            {ocupado === 'png' ? 'Gerando…' : 'Baixar PNG'}
          </button>
          <button className={botao} disabled={lista.itens.length === 0 || !!ocupado} onClick={() => rodar('csv', () => baixarCsv(d))}>
            Baixar lista de peças (CSV)
          </button>
          {host.aoEnviarPecas && (
            <button
              className={botao}
              disabled={!d.orcamentoId || lista.itens.length === 0 || !!ocupado}
              onClick={() => rodar('plano', () => host.aoEnviarPecas!(d.orcamentoId, lista.itens))}
            >
              {ocupado === 'plano' ? 'Enviando…' : 'Enviar ao plano de corte'}
            </button>
          )}
        </div>
        {host.aoEnviarPecas && !d.orcamentoId && (
          <p className="text-xs text-slate-500">Para enviar ao plano de corte, ligue o desenho a um orçamento em Dados do projeto.</p>
        )}

        {lista.itens.length > 0 && (
          <div className="max-h-40 overflow-auto rounded border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-2 py-1">Peça</th>
                  <th className="px-2 py-1 text-right">Compr.</th>
                  <th className="px-2 py-1 text-right">Larg.</th>
                  <th className="px-2 py-1 text-right">Qtd</th>
                  <th className="px-2 py-1 text-right">Recortes</th>
                  {lista.areaMolhadaTotal > 0 && <th className="px-2 py-1 text-right text-blue-600">Molhada</th>}
                  {lista.areaMolhadaTotal > 0 && <th className="px-2 py-1 text-right">Seca</th>}
                  <th className="px-2 py-1 text-right">m²</th>
                </tr>
              </thead>
              <tbody>
                {lista.itens.map((i, n) => (
                  <tr key={n} className="border-t border-slate-100">
                    <td className="px-2 py-1">
                      {i.nome}
                      {i.acabamento && <span className="block text-[10px] text-slate-400">Borda: {i.acabamento}</span>}
                      {i.criterio.length > 0 && (
                        <span className="block text-[10px] text-slate-400">A critério do marmorista: {i.criterio.join('; ')}</span>
                      )}
                    </td>
                    <td className="px-2 py-1 text-right">{i.comprimento}</td>
                    <td className="px-2 py-1 text-right">{i.largura}</td>
                    <td className="px-2 py-1 text-right">{i.quantidade}</td>
                    <td className="px-2 py-1 text-right">{i.recortes}</td>
                    {lista.areaMolhadaTotal > 0 && <td className="px-2 py-1 text-right text-blue-600">{fmtM2(i.areaMolhada * i.quantidade)}</td>}
                    {lista.areaMolhadaTotal > 0 && <td className="px-2 py-1 text-right">{fmtM2(i.areaSeca * i.quantidade)}</td>}
                    <td className="px-2 py-1 text-right">{fmtM2(i.area * i.quantidade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-400">
          O PDF tem o desenho com a legenda, a vista 3D (quando há peças) e a lista de materiais e peças. O PNG sai em 300 dpi, só com o desenho e a legenda.
        </p>
      </div>
    </Modal>
  )
}
