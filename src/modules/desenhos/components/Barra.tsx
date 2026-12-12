import { useDesenhoStore } from '../store'
import { LISTA_FERRAMENTAS, type FerramentaId } from '../tools/ferramentas'

const ICONES: Record<FerramentaId, React.ReactNode> = {
  selecionar: <path d="M5 3l14 7-6 2-2 6z" />,
  linha: <path d="M4 20L20 4" />,
  polilinha: <path d="M4 19L9 8L14 15L20 5" />,
  arco: <path d="M4 19C4 8 20 8 20 19" />,
  cota: <path d="M4 7v10M20 7v10M4 12h16M4 12l3-2M4 12l3 2M20 12l-3-2M20 12l-3 2" />,
  retangulo: <rect x="4" y="6" width="16" height="12" />,
  circulo: <circle cx="12" cy="12" r="8" />,
  texto: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  mover: <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />,
  girar: <path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5" />,
  espelhar: <path d="M12 3v18M8 7L3 17h5zM16 7l5 10h-5z" />,
  deslocar: <path d="M4 18L16 6M8 21L20 9" />,
  aparar: <path d="M4 20L20 4M4 8h6M14 16h6M9 12l-3-3M15 12l3 3" />,
  arredondar: <path d="M4 20V10a6 6 0 0 1 6-6h10" />,
  mao: <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />,
}

/** Barra de ferramentas vertical. */
export function Barra() {
  const ferramenta = useDesenhoStore((s) => s.ferramenta)
  const selecionar = useDesenhoStore((s) => s.selecionarFerramenta)
  const pecasAberto = useDesenhoStore((s) => s.painelPecas)
  const alternarPecas = useDesenhoStore((s) => s.alternarPainelPecas)
  const juntarLinhas = useDesenhoStore((s) => s.juntarLinhas)

  return (
    <nav className="flex w-12 flex-col items-center gap-1 border-r border-slate-200 bg-white py-2">
      {LISTA_FERRAMENTAS.map((f) => {
        const ativa = ferramenta === f.id
        return (
          <button
            key={f.id}
            onClick={() => selecionar(f.id)}
            title={`${f.rotulo} (${f.atalho})`}
            aria-label={f.rotulo}
            aria-pressed={ativa}
            className={`flex h-10 w-10 items-center justify-center rounded ${
              ativa ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {ICONES[f.id]}
            </svg>
          </button>
        )
      })}

      <button
        onClick={juntarLinhas}
        title="Juntar linhas em contorno (J): linhas e arcos que se encostam viram um contorno fechado, que vira peça na lista e no 3D"
        aria-label="Juntar linhas"
        className="mt-auto flex h-10 w-10 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 18V6l8-3 8 3v12M4 18h16M9 11l2 2 4-4" />
        </svg>
      </button>

      <button
        onClick={alternarPecas}
        title="Peças prontas"
        aria-label="Peças prontas"
        aria-pressed={pecasAberto}
        className={`flex h-10 w-10 items-center justify-center rounded ${
          pecasAberto ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
        </svg>
      </button>
    </nav>
  )
}
