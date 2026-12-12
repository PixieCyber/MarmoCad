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
  mao: <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />,
}

/** Barra de ferramentas vertical. */
export function Barra() {
  const ferramenta = useDesenhoStore((s) => s.ferramenta)
  const selecionar = useDesenhoStore((s) => s.selecionarFerramenta)
  const pecasAberto = useDesenhoStore((s) => s.painelPecas)
  const alternarPecas = useDesenhoStore((s) => s.alternarPainelPecas)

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
        onClick={alternarPecas}
        title="Peças prontas"
        aria-label="Peças prontas"
        aria-pressed={pecasAberto}
        className={`mt-auto flex h-10 w-10 items-center justify-center rounded ${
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
