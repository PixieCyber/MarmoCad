import { useEffect, useMemo, useRef, useState } from 'react'
import { useDesenhoStore } from '../store'
import { Modal } from './Modal'
import { modeloDoDesenho, temPecas3D } from '../engine/modelo3d'
import type { Desenho } from '../types'

/** Visualizador 3D: gira com o botão esquerdo, move com o direito e dá zoom com a roda. */
export function ModalTridi() {
  const aberto = useDesenhoStore((s) => s.modal === 'tridi')
  const abrirModal = useDesenhoStore((s) => s.abrirModal)
  const desenho = useDesenhoStore((s) => s.desenho)
  if (!aberto) return null
  return <Conteudo desenho={desenho} fechar={() => abrirModal(null)} />
}

function Conteudo({ desenho, fechar }: { desenho: Desenho; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [erro, setErro] = useState('')
  const modelo = useMemo(() => modeloDoDesenho(desenho), [desenho])
  const vazio = !temPecas3D(modelo)

  useEffect(() => {
    if (vazio || !ref.current) return
    const el = ref.current
    let parar = false
    let limpar = () => {}
    ;(async () => {
      try {
        const T = await import('three')
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
        const { criarCena, posicionarCamera, prepararRenderer } = await import('../engine/cena3d')
        if (parar) return
        const w = el.clientWidth
        const h = el.clientHeight
        const r = new T.WebGLRenderer({ antialias: true })
        prepararRenderer(T, r)
        r.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        r.setSize(w, h)
        el.appendChild(r.domElement)
        const c = criarCena(T, modelo)
        const cam = new T.PerspectiveCamera(35, w / h)
        const alvo = posicionarCamera(T, cam, c)
        const ctl = new OrbitControls(cam, r.domElement)
        ctl.target.copy(alvo)
        ctl.enableDamping = true
        let anim = 0
        const loop = () => {
          ctl.update()
          r.render(c.cena, cam)
          anim = requestAnimationFrame(loop)
        }
        loop()
        const redim = () => {
          const nw = el.clientWidth
          const nh = el.clientHeight
          r.setSize(nw, nh)
          cam.aspect = nw / nh
          cam.updateProjectionMatrix()
        }
        window.addEventListener('resize', redim)
        limpar = () => {
          cancelAnimationFrame(anim)
          window.removeEventListener('resize', redim)
          ctl.dispose()
          r.dispose()
          r.domElement.remove()
        }
      } catch {
        setErro('Não foi possível iniciar o 3D neste navegador (WebGL indisponível).')
      }
    })()
    return () => {
      parar = true
      limpar()
    }
  }, [modelo, vazio])

  return (
    <Modal titulo="Desenho 3D" aoFechar={fechar} largura="max-w-4xl">
      {vazio ? (
        <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Nada para mostrar em 3D. Insira uma peça pronta (ou desenhe um retângulo ou polígono fechado).
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div ref={ref} className="h-[60vh] w-full overflow-hidden rounded border border-slate-300 bg-slate-50" aria-label="Desenho 3D" />
          {erro && <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
          <p className="text-xs text-slate-500">
            Botão esquerdo gira · direito move · roda dá zoom. Em azul, a área molhada; a saia e a bacia da cuba aparecem com a profundidade informada. Cotas em mm.
          </p>
        </div>
      )}
    </Modal>
  )
}
