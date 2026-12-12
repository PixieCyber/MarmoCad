import { useEffect, useMemo, useRef } from 'react'
import { useDesenhoStore } from '../store'
import { mundoParaTela, telaParaMundo } from '../engine/viewport'
import { multiplos, passosDaGrade } from '../engine/grade'
import { Reguas } from './Reguas'

export function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const arrastando = useRef<{ x: number; y: number } | null>(null)

  const viewport = useDesenhoStore((s) => s.viewport)
  const cursor = useDesenhoStore((s) => s.cursor)
  const { w, h } = useDesenhoStore((s) => s.tamanho)
  const definirTamanho = useDesenhoStore((s) => s.definirTamanho)
  const panear = useDesenhoStore((s) => s.panear)
  const zoomEm = useDesenhoStore((s) => s.zoomEm)
  const definirCursor = useDesenhoStore((s) => s.definirCursor)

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
      zoomEm({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-e.deltaY * 0.0015))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomEm])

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
    // Botão esquerdo ou do meio: arrasta a vista (pan)
    if (e.button !== 0 && e.button !== 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    arrastando.current = { x: e.clientX, y: e.clientY }
  }

  function aoMover(e: React.PointerEvent) {
    const p = posicao(e)
    definirCursor(telaParaMundo(p, viewport))
    if (arrastando.current) {
      panear(e.clientX - arrastando.current.x, e.clientY - arrastando.current.y)
      arrastando.current = { x: e.clientX, y: e.clientY }
    }
  }

  function aoSoltar() {
    arrastando.current = null
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-white">
      <svg
        ref={svgRef}
        width={w}
        height={h}
        className={`absolute inset-0 touch-none ${arrastando.current ? 'cursor-grabbing' : 'cursor-crosshair'}`}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerLeave={() => definirCursor(null)}
      >
        {/* Grade */}
        <path d={grade.menor} stroke="#e5e7eb" strokeWidth={1} fill="none" />
        <path d={grade.maior} stroke="#cbd5e1" strokeWidth={1} fill="none" />

        {/* Eixos X (vermelho) e Y (verde) passando pela origem */}
        <line x1={0} x2={w} y1={origem.y} y2={origem.y} stroke="#ef4444" strokeWidth={1} opacity={0.7} />
        <line x1={origem.x} x2={origem.x} y1={0} y2={h} stroke="#22c55e" strokeWidth={1} opacity={0.7} />

        {/* Aqui entrarão as entidades do desenho (Sprint 2) */}

        <Reguas w={w} h={h} viewport={viewport} cursor={cursor} />
      </svg>
    </div>
  )
}
