import { useEffect, useMemo, useRef, useState } from 'react'
import { useDesenhoStore } from '../store'
import { mundoParaTela, telaParaMundo } from '../engine/viewport'
import { Entidades } from './Entidades'
import { Previa } from './Previa'
import { CaixaSelecao } from './CaixaSelecao'
import { Folha } from './Folha'
import { multiplos, passosDaGrade } from '../engine/grade'
import { Reguas } from './Reguas'

export function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const arrastando = useRef<{ x: number; y: number } | null>(null)
  const [movendoVista, setMovendoVista] = useState(false) // só para o cursor (refs não podem ser lidas ao desenhar)

  const viewport = useDesenhoStore((s) => s.viewport)
  const cursor = useDesenhoStore((s) => s.cursor)
  const entidades = useDesenhoStore((s) => s.desenho.entidades)
  const ferramenta = useDesenhoStore((s) => s.ferramenta)
  const moverPonteiro = useDesenhoStore((s) => s.moverPonteiro)
  const sairDaArea = useDesenhoStore((s) => s.sairDaArea)
  const clicar = useDesenhoStore((s) => s.clicar)
  const cancelar = useDesenhoStore((s) => s.cancelar)
  const espaco = useRef(false)
  const escala = useDesenhoStore((s) => s.desenho.escala)
  const selecao = useDesenhoStore((s) => s.selecao)
  const hover = useDesenhoStore((s) => s.hover)
  const arrasto = useDesenhoStore((s) => s.arrasto)
  const pressionarSelecao = useDesenhoStore((s) => s.pressionarSelecao)
  const soltarSelecao = useDesenhoStore((s) => s.soltarSelecao)
  const { w, h } = useDesenhoStore((s) => s.tamanho)
  const definirTamanho = useDesenhoStore((s) => s.definirTamanho)
  const panear = useDesenhoStore((s) => s.panear)
  const zoomEm = useDesenhoStore((s) => s.zoomEm)
  const textoNovo = useDesenhoStore((s) => s.textoNovo)
  const confirmarTexto = useDesenhoStore((s) => s.confirmarTexto)
  const cancelarTexto = useDesenhoStore((s) => s.cancelarTexto)

  // Acompanha o tamanho da área de desenho
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const obs = new ResizeObserver(([entrada]) => {
      const { width, height } = entrada.contentRect
      definirTamanho(Math.round(width), Math.round(height))
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [definirTamanho])

  // Zoom com a roda do mouse (precisa ser não-passivo para impedir a rolagem da página)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = svg.getBoundingClientRect()
      const p = { x: e.clientX - r.left, y: e.clientY - r.top }
      zoomEm(p, Math.exp(-e.deltaY * 0.0015))
      moverPonteiro(p)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomEm, moverPonteiro])

  // Barra de espaço: arrasta a vista temporariamente
  useEffect(() => {
    const abaixo = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT')) return
      if (e.code === 'Space') {
        espaco.current = true
        e.preventDefault()
      }
    }
    const acima = (e: KeyboardEvent) => {
      if (e.code === 'Space') espaco.current = false
    }
    window.addEventListener('keydown', abaixo)
    window.addEventListener('keyup', acima)
    return () => {
      window.removeEventListener('keydown', abaixo)
      window.removeEventListener('keyup', acima)
    }
  }, [])

  // Linhas da grade (um único path por tipo, para ficar leve)
  const grade = useMemo(() => {
    if (w === 0 || h === 0) return { menor: '', maior: '' }
    const { menor, maior } = passosDaGrade(viewport.zoom)
    const p0 = telaParaMundo({ x: 0, y: 0 }, viewport)
    const p1 = telaParaMundo({ x: w, y: h }, viewport)
    let dMenor = ''
    let dMaior = ''
    for (const v of multiplos(p0.x, p1.x, menor)) {
      const x = mundoParaTela({ x: v, y: 0 }, viewport).x
      const seg = `M${x} 0V${h}`
      if (v % maior === 0) dMaior += seg
      else dMenor += seg
    }
    for (const v of multiplos(p1.y, p0.y, menor)) {
      const y = mundoParaTela({ x: 0, y: v }, viewport).y
      const seg = `M0 ${y}H${w}`
      if (v % maior === 0) dMaior += seg
      else dMenor += seg
    }
    return { menor: dMenor, maior: dMaior }
  }, [viewport, w, h])

  const origem = mundoParaTela({ x: 0, y: 0 }, viewport)

  function posicao(e: React.PointerEvent) {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function aoPressionar(e: React.PointerEvent) {
    if (e.button === 2) return cancelar() // botão direito cancela

    const arrastar = e.button === 1 || ferramenta === 'mao' || espaco.current
    if (arrastar && (e.button === 0 || e.button === 1)) {
      e.currentTarget.setPointerCapture(e.pointerId)
      arrastando.current = { x: e.clientX, y: e.clientY }
      setMovendoVista(true)
      return
    }
    if (e.button === 0) {
      moverPonteiro(posicao(e)) // garante o snap também em toque (sem mover antes)
      if (ferramenta === 'selecionar') {
        e.currentTarget.setPointerCapture(e.pointerId)
        pressionarSelecao(e.shiftKey)
      } else {
        clicar()
      }
    }
  }

  function aoMover(e: React.PointerEvent) {
    if (arrastando.current) {
      panear(e.clientX - arrastando.current.x, e.clientY - arrastando.current.y)
      arrastando.current = { x: e.clientX, y: e.clientY }
    }
    moverPonteiro(posicao(e))
  }

  function aoSoltar() {
    arrastando.current = null
    setMovendoVista(false)
    soltarSelecao()
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-white">
      <svg
        ref={svgRef}
        width={w}
        height={h}
        className={`absolute inset-0 touch-none ${movendoVista ? 'cursor-grabbing' : ferramenta === 'mao'
            ? 'cursor-grab'
            : ferramenta === 'selecionar'
              ? hover || arrasto
                ? 'cursor-move'
                : 'cursor-default'
              : 'cursor-crosshair'}`}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerLeave={sairDaArea}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Folha />

        {/* Grade */}
        <path d={grade.menor} stroke="#e5e7eb" strokeWidth={1} fill="none" />
        <path d={grade.maior} stroke="#cbd5e1" strokeWidth={1} fill="none" />

        {/* Eixos X (vermelho) e Y (verde) passando pela origem */}
        <line x1={0} x2={w} y1={origem.y} y2={origem.y} stroke="#ef4444" strokeWidth={1} opacity={0.7} />
        <line x1={origem.x} x2={origem.x} y1={0} y2={h} stroke="#22c55e" strokeWidth={1} opacity={0.7} />

        <Entidades
          lista={entidades}
          viewport={viewport}
          escala={escala}
          selecao={selecao}
          hover={hover}
          delta={arrasto?.delta ?? null}
        />
        <Previa />
        <CaixaSelecao />

        <Reguas w={w} h={h} viewport={viewport} cursor={cursor} />
      </svg>
      {textoNovo && (
        <input
          key={`${textoNovo.x},${textoNovo.y}`}
          ref={(el) => {
            // foca depois do clique terminar, senão o próprio clique tira o foco
            if (el) setTimeout(() => el.focus(), 30)
          }}
          maxLength={200}
          aria-label="Texto do desenho"
          placeholder="Digite o texto e Enter"
          style={{ left: mundoParaTela(textoNovo, viewport).x, top: mundoParaTela(textoNovo, viewport).y - 28 }}
          className="absolute z-10 w-64 rounded border border-blue-500 bg-white px-2 py-1 text-sm shadow"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirmarTexto(e.currentTarget.value)
            if (e.key === 'Escape') cancelarTexto()
          }}
        />
      )}
    </div>
  )
}
