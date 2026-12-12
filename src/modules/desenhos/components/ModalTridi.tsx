import { useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { useDesenhoStore } from '../store'
import { Modal } from './Modal'
import { modeloDoDesenho, temPecas3D } from '../engine/modelo3d'
import type { Estilo, Vista } from '../engine/cena3d'
import type { Desenho } from '../types'

const ESTILOS: { id: Estilo; rotulo: string }[] = [
  { id: 'real', rotulo: 'Realista' },
  { id: 'conceitual', rotulo: 'Conceitual' },
  { id: 'ocultas', rotulo: 'Linhas ocultas' },
  { id: 'aramado', rotulo: 'Aramado 3D' },
]
const VISTAS: { id: Vista; rotulo: string }[] = [
  { id: 'iso', rotulo: 'Isométrica' },
  { id: 'superior', rotulo: 'Superior' },
  { id: 'frontal', rotulo: 'Frontal' },
  { id: 'direita', rotulo: 'Direita' },
  { id: 'esquerda', rotulo: 'Esquerda' },
]

type Api = { vista: (v: Vista) => void; ortografica: (o: boolean) => void }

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
  const api = useRef<Api | null>(null)
  const [erro, setErro] = useState('')
  const [estilo, setEstilo] = useState<Estilo>('real')
  const [orto, setOrto] = useState(false)
  const modelo = useMemo(() => modeloDoDesenho(desenho), [desenho])
  const vazio = !temPecas3D(modelo)
  // Posição da câmera guardada para não "pular" ao trocar de estilo
  const guardada = useRef<{ pos: THREE.Vector3; alvo: THREE.Vector3 } | null>(null)

  useEffect(() => {
    if (vazio || !ref.current) return
    const el = ref.current
    let parar = false
    let limpar = () => {}
    ;(async () => {
      try {
        const { carregar3d, criarCena, posicionarCamera, prepararRenderer, ajustarLinhas } = await import('../engine/cena3d')
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
        const { T, L } = await carregar3d()
        if (parar) return
        const w = el.clientWidth
        const h = el.clientHeight
        const pr = Math.min(window.devicePixelRatio || 1, 2)
        const r = new T.WebGLRenderer({ antialias: true })
        prepararRenderer(T, r)
        r.setPixelRatio(pr)
        r.setSize(w, h)
        el.appendChild(r.domElement)
        const c = criarCena(T, L, modelo, estilo)
        ajustarLinhas(c, w, h, pr)

        const persp = new T.PerspectiveCamera(35, w / h)
        const meia = c.raio * 1.7
        const ortoCam = new T.OrthographicCamera(-meia * (w / h), meia * (w / h), meia, -meia)
        let cam: THREE.PerspectiveCamera | THREE.OrthographicCamera = orto ? ortoCam : persp
        const alvo = posicionarCamera(T, persp, c)
        posicionarCamera(T, ortoCam, c)
        if (guardada.current) {
          for (const k of [persp, ortoCam]) {
            k.position.copy(guardada.current.pos)
            k.lookAt(guardada.current.alvo)
          }
        }
        const ctl = new OrbitControls(cam, r.domElement)
        ctl.target.copy(guardada.current?.alvo ?? alvo)
        ctl.enableDamping = true
        ctl.update()

        let ultimaVista: Vista = 'iso'
        const trocar = (para: THREE.PerspectiveCamera | THREE.OrthographicCamera) => {
          para.position.copy(cam.position)
          para.lookAt(ctl.target)
          para.zoom = 1
          posicionarCamera(T, para, c, ultimaVista)
          ctl.target.copy(c.caixa.getCenter(new T.Vector3()))
          cam = para
          ctl.object = para
          ctl.update()
        }
        api.current = {
          vista: (v) => {
            ultimaVista = v
            posicionarCamera(T, cam, c, v)
            ctl.target.copy(c.caixa.getCenter(new T.Vector3()))
            ctl.update()
          },
          ortografica: (o) => trocar(o ? ortoCam : persp),
        }

        let anim = 0
        const loop = () => {
          ctl.update()
          guardada.current = { pos: cam.position.clone(), alvo: ctl.target.clone() }
          r.render(c.cena, cam)
          anim = requestAnimationFrame(loop)
        }
        loop()
        const redim = () => {
          const nw = el.clientWidth
          const nh = el.clientHeight
          if (!nw || !nh) return
          r.setSize(nw, nh)
          ajustarLinhas(c, nw, nh, pr)
          persp.aspect = nw / nh
          persp.updateProjectionMatrix()
          ortoCam.left = -meia * (nw / nh)
          ortoCam.right = meia * (nw / nh)
          ortoCam.updateProjectionMatrix()
        }
        window.addEventListener('resize', redim)
        limpar = () => {
          cancelAnimationFrame(anim)
          window.removeEventListener('resize', redim)
          ctl.dispose()
          r.dispose()
          r.domElement.remove()
          api.current = null
        }
      } catch {
        setErro('Não foi possível iniciar o 3D neste navegador (WebGL indisponível).')
      }
    })()
    return () => {
      parar = true
      limpar()
    }
    // A projeção (orto) é trocada sem refazer a cena
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo, vazio, estilo])

  const botao = 'rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-100'
  const ativo = 'rounded border border-blue-600 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700'

  return (
    <Modal titulo="Desenho 3D" aoFechar={fechar} largura="max-w-5xl">
      {vazio ? (
        <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Nada para mostrar em 3D. Insira uma peça pronta ou desenhe um retângulo, círculo ou polígono fechado.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-slate-500">Estilo</span>
            {ESTILOS.map((e) => (
              <button key={e.id} className={estilo === e.id ? ativo : botao} onClick={() => setEstilo(e.id)}>
                {e.rotulo}
              </button>
            ))}
            <span className="mx-2 text-slate-300">|</span>
            <span className="mr-1 text-xs text-slate-500">Vista</span>
            {VISTAS.map((v) => (
              <button key={v.id} className={botao} onClick={() => api.current?.vista(v.id)}>
                {v.rotulo}
              </button>
            ))}
            <span className="mx-2 text-slate-300">|</span>
            <button
              className={orto ? ativo : botao}
              onClick={() => {
                api.current?.ortografica(!orto)
                setOrto(!orto)
              }}
              title="Ortográfica: sem perspectiva, como nas vistas técnicas"
            >
              Ortográfica
            </button>
          </div>
          <div ref={ref} className="h-[62vh] w-full overflow-hidden rounded border border-slate-300 bg-white" aria-label="Desenho 3D" />
          {erro && <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
          <p className="text-xs text-slate-500">
            Botão esquerdo gira · direito move · roda dá zoom. Cotas e profundidades em mm; em azul, a área molhada. Para extrudar um
            desenho livre, selecione-o e preencha &quot;3D: Altura&quot; nas propriedades.
          </p>
        </div>
      )}
    </Modal>
  )
}
