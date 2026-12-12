import { Canvas } from './modules/desenhos/components/Canvas'
import { useDesenhoStore } from './modules/desenhos/store'
import { PX_POR_MM } from './modules/desenhos/engine/viewport'

export default function App() {
  const zoom = useDesenhoStore((s) => s.viewport.zoom)
  const cursor = useDesenhoStore((s) => s.cursor)
  const tamanho = useDesenhoStore((s) => s.tamanho)
  const zoomEm = useDesenhoStore((s) => s.zoomEm)
  const enquadrar = useDesenhoStore((s) => s.enquadrar)

  const centro = { x: tamanho.w / 2, y: tamanho.h / 2 }
  const botao =
    'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100 active:bg-slate-200'

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-800">
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <h1 className="text-lg font-bold text-blue-600">MarmoCAD</h1>
        <div className="ml-auto flex gap-2">
          <button className={botao} onClick={() => zoomEm(centro, 1 / 1.25)} title="Diminuir zoom">
            −
          </button>
          <button className={botao} onClick={() => zoomEm(centro, 1.25)} title="Aumentar zoom">
            +
          </button>
          <button className={botao} onClick={enquadrar}>
            Origem
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1">
        <Canvas />
      </main>

      <footer className="flex gap-6 border-t border-slate-200 bg-white px-4 py-1 font-mono text-xs text-slate-600">
        <span>X: {cursor ? cursor.x.toFixed(1) : '—'} mm</span>
        <span>Y: {cursor ? cursor.y.toFixed(1) : '—'} mm</span>
        <span className="ml-auto">Zoom: {Math.round((zoom / PX_POR_MM) * 100)}%</span>
      </footer>
    </div>
  )
}
