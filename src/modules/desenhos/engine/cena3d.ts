import type * as THREE from 'three'
import type { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import type { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import type { Modelo3D } from './modelo3d'
import { recortarNaCaixa } from '../exportar/pecas'

type Three = typeof import('three')

/** Linhas grossas (o WebGL só desenha linhas de 1 px): vêm de módulos do Three. */
export type Lib = {
  LineSegments2: typeof LineSegments2
  LineSegmentsGeometry: typeof LineSegmentsGeometry
  LineMaterial: typeof LineMaterial
}

/** Estilos visuais, como no AutoCAD: realista, conceitual, linhas ocultas e aramado. */
export type Estilo = 'real' | 'conceitual' | 'ocultas' | 'aramado'

export async function carregar3d(): Promise<{ T: Three; L: Lib }> {
  const [T, a, b, c] = await Promise.all([
    import('three'),
    import('three/examples/jsm/lines/LineSegments2.js'),
    import('three/examples/jsm/lines/LineSegmentsGeometry.js'),
    import('three/examples/jsm/lines/LineMaterial.js'),
  ])
  return { T, L: { LineSegments2: a.LineSegments2, LineSegmentsGeometry: b.LineSegmentsGeometry, LineMaterial: c.LineMaterial } }
}

/** Ajusta a espessura e a resolução das linhas ao tamanho (em px) e ao pixel ratio do desenho. */
export function ajustarLinhas(c: Cena, w: number, h: number, pr: number) {
  for (const m of c.linhas) {
    m.resolution.set(w * pr, h * pr)
    m.linewidth = 1.6 * pr
  }
}

const COR_MOLHADA = 0x2f7df6

export type Cena = {
  cena: THREE.Scene
  linhas: LineMaterial[]
  /** Centro e tamanho da caixa que envolve tudo (mm, já em coordenadas do mundo 3D) */
  centro: THREE.Vector3
  raio: number
  /** Caixa de tudo o que aparece (peças, cotas e rótulos), para enquadrar a câmera sem cortar */
  caixa: THREE.Box3
}

/** Cor da pedra pelo nome do material (ex.: "Granito preto São Gabriel"). */
export function corDaPedra(material: string): { pedra: number; saia: number } {
  const m = material.toLowerCase()
  const tom = (pedra: number, saia: number) => ({ pedra, saia })
  if (/pret|black|absoluto|gabriel|ubatuba/.test(m)) return tom(0x2b2d31, 0x222428)
  if (/branc|white|siena|carrara|prime|dallas|ice/.test(m)) return tom(0xf1efe9, 0xdcd9d0)
  if (/verde|green/.test(m)) return tom(0x3e5a45, 0x334a39)
  if (/cinza|gray|grey|andorinha|corumb|platin/.test(m)) return tom(0x9a9c9e, 0x85878a)
  if (/bege|beige|crema|travertin|marfim|ivory/.test(m)) return tom(0xd9c9a8, 0xc5b593)
  if (/marrom|brown|tabaco|caf[eé]|imperial/.test(m)) return tom(0x6b4a36, 0x5a3e2d)
  if (/vermelh|red|bord[oô]/.test(m)) return tom(0x8a3a34, 0x76312c)
  return tom(0xd8d3c8, 0xc2bdb0)
}

/** Textura de pedra: fundo liso com pintinhas finas (só no navegador). */
function texturaPedra(T: Three, cor: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')
  if (!x) return null
  const base = new T.Color(cor)
  x.fillStyle = `#${base.getHexString()}`
  x.fillRect(0, 0, 256, 256)
  const claro = base.r * 0.3 + base.g * 0.59 + base.b * 0.11 > 0.35
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 2600; i++) {
    const t = rnd() < 0.5
    x.fillStyle = t === claro ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)'
    x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.6, 1 + rnd() * 1.6)
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Sombras suaves e cores fiéis: usar em todo renderer criado para a cena. */
export function prepararRenderer(T: Three, r: THREE.WebGLRenderer) {
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFSoftShadowMap
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.05
}

/** Etiqueta de texto que sempre olha para a câmera. */
function etiqueta(T: Three, texto: string, tamanho: number, cor = '#0f172a'): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const x = c.getContext('2d')!
  x.fillStyle = 'rgba(255,255,255,0.88)'
  x.beginPath()
  x.roundRect(4, 8, 248, 48, 10)
  x.fill()
  x.fillStyle = cor
  x.font = 'bold 30px Helvetica, Arial, sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(texto, 128, 33)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }))
  sp.scale.set(tamanho, tamanho / 4, 1)
  sp.renderOrder = 10
  return sp
}

type P = { x: number; y: number }

/** Contorno deslocado para dentro: `dist[i]` é o deslocamento da aresta i (de pts[i] a pts[i+1]); cada canto fica no encontro das arestas deslocadas. */
export function anelDeslocado(pts: P[], dist: number[]): P[] {
  const n = pts.length
  let area = 0
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % n]
    area += a.x * b.y - b.x * a.y
  })
  const ccw = area > 0
  const nor = pts.map((a, i) => {
    const b = pts[(i + 1) % n]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const L = Math.hypot(dx, dy) || 1
    return ccw ? { x: -dy / L, y: dx / L } : { x: dy / L, y: -dx / L }
  })
  return pts.map((p, i) => {
    const e1 = (i + n - 1) % n
    const n1 = nor[e1]
    const n2 = nor[i]
    const d1 = dist[e1]
    const d2 = dist[i]
    const c = n1.x * n2.x + n1.y * n2.y
    const den = 1 - c * c
    if (den < 1e-6) return { x: p.x + n2.x * d2, y: p.y + n2.y * d2 }
    const a = (d1 - d2 * c) / den
    const b = (d2 - d1 * c) / den
    return { x: p.x + n1.x * a + n2.x * b, y: p.y + n1.y * a + n2.y * b }
  })
}

/** Monta a cena 3D: plano da planta no chão (X, Z) e a altura em Y. Planta (x, y) vira (x, -y). */
export function criarCena(T: Three, L: Lib, m: Modelo3D, estilo: Estilo = 'real'): Cena {
  const cena = new T.Scene()
  const aramado = estilo === 'aramado'
  const ocultas = estilo === 'ocultas' || aramado
  const realista = estilo === 'real'
  cena.background = new T.Color(ocultas ? 0xffffff : 0xf1f5f9)
  const grupo = new T.Group()
  grupo.rotation.x = -Math.PI / 2 // trabalhamos em (x, y, z-para-cima) e giramos tudo uma vez
  cena.add(grupo)
  /** Onde os objetos novos entram: o grupo geral ou o grupo de uma peça (com sua elevação) */
  let alvo: THREE.Object3D = grupo

  const cores = corDaPedra(m.material)
  const tex = texturaPedra(T, cores.pedra)
  const texSaia = texturaPedra(T, cores.saia)
  if (tex) tex.repeat.set(1 / 400, 1 / 400)
  if (texSaia) texSaia.repeat.set(1 / 400, 1 / 400)

  const poly = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }
  // Em linhas ocultas e aramado os materiais são planos e brancos (ou invisíveis); nos outros, de pedra
  const std = (extra: THREE.MeshStandardMaterialParameters): THREE.Material => {
    if (ocultas) return new T.MeshBasicMaterial({ color: 0xffffff, side: extra.side, visible: !aramado, ...poly })
    return new T.MeshStandardMaterial({ ...extra, ...poly })
  }
  const matPedra = std({ color: tex && realista ? 0xffffff : cores.pedra, map: realista ? tex : null, roughness: 0.32, metalness: 0.08 })
  const matSaia = std({ color: texSaia && realista ? 0xffffff : cores.saia, map: realista ? texSaia : null, roughness: 0.4, metalness: 0.05 })
  const matBacia = std({ color: 0xf8fafc, roughness: 0.15, metalness: 0.1, side: T.BackSide })
  const matPedraDupla = std({ color: tex && realista ? 0xffffff : cores.pedra, map: realista ? tex : null, roughness: 0.32, metalness: 0.08, side: T.DoubleSide })
  const matEsculpida = matPedraDupla
  const matPorcelana = std({ color: 0xfafafa, roughness: 0.12, metalness: 0.05, side: T.DoubleSide })
  const matParede = std({ color: 0xe2e8f0, roughness: 0.9, metalness: 0 })
  const matLinha = new L.LineMaterial({ color: 0x111827, linewidth: 1.6, depthTest: !aramado })
  const linhasMat: LineMaterial[] = [matLinha]

  /** Arestas nítidas (linhas grossas) de uma geometria; `costuras` são alturas de emendas internas que não são arestas reais. */
  const arestas = (geo: THREE.BufferGeometry, costuras: number[] = [], matL: LineMaterial = matLinha) => {
    const pos = new T.EdgesGeometry(geo, 30).getAttribute('position')
    const out: number[] = []
    for (let i = 0; i + 1 < pos.count; i += 2) {
      const za = pos.getZ(i)
      const zb = pos.getZ(i + 1)
      if (costuras.length && Math.abs(za - zb) < 1e-4 && costuras.some((c) => Math.abs(c - za) < 1e-3)) continue
      out.push(pos.getX(i), pos.getY(i), za, pos.getX(i + 1), pos.getY(i + 1), zb)
    }
    if (out.length === 0) return
    const g = new L.LineSegmentsGeometry()
    g.setPositions(out)
    const ls = new L.LineSegments2(g, matL)
    ls.renderOrder = 2
    alvo.add(ls)
  }

  const forma = (pts: { x: number; y: number }[], furos: { x: number; y: number }[][]) => {
    const s = new T.Shape(pts.map((p) => new T.Vector2(p.x, p.y)))
    for (const f of furos) s.holes.push(new T.Path(f.map((p) => new T.Vector2(p.x, p.y))))
    return s
  }
  // O mapeamento de textura usa as coordenadas do mundo (mm), em vez do UV padrão do Three
  const uvMundo = (g: THREE.BufferGeometry) => {
    const pos = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    if (!pos || !uv) return
    const n = g.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
      const nz = Math.abs(n?.getZ(i) ?? 1)
      const nx = Math.abs(n?.getX(i) ?? 0)
      if (nz > 0.5) uv.setXY(i, pos.getX(i), pos.getY(i))
      else if (nx > 0.5) uv.setXY(i, pos.getY(i), pos.getZ(i))
      else uv.setXY(i, pos.getX(i), pos.getZ(i))
    }
  }
  const solido = (geo: THREE.BufferGeometry, mat: THREE.Material, linhas = true, costuras: number[] = []) => {
    uvMundo(geo)
    const malha = new T.Mesh(geo, mat)
    malha.castShadow = !ocultas
    malha.receiveShadow = !ocultas
    alvo.add(malha)
    if (linhas) arestas(geo, costuras)
  }

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let topoZ = 0
  let profMax = 0

  let rotulosPeca = 0
  const rotulos: { txt: string; x: number; y: number; z: number }[] = []
  const centroDe = (pts: { x: number; y: number }[]) => ({
    x: pts.reduce((t, q) => t + q.x, 0) / pts.length,
    y: pts.reduce((t, q) => t + q.y, 0) / pts.length,
  })
  /** Faixa entre anéis de mesmo número de pontos (cada anel em uma altura). */
  const loft = (aneis: { pts: { x: number; y: number }[]; z: number }[], mat: THREE.Material, fechado = true) => {
    const n = aneis[0].pts.length
    const pos: number[] = []
    for (const a of aneis) for (const q of a.pts) pos.push(q.x, q.y, a.z)
    const idx: number[] = []
    for (let k = 0; k < aneis.length - 1; k++)
      for (let i = 0; i < (fechado ? n : n - 1); i++) {
        const j = (i + 1) % n
        const a0 = k * n + i
        const a1 = k * n + j
        const b0 = (k + 1) * n + i
        const b1 = (k + 1) * n + j
        idx.push(a0, a1, b1, a0, b1, b0)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const malha = new T.Mesh(g, mat)
    malha.castShadow = !ocultas
    malha.receiveShadow = !ocultas
    alvo.add(malha)
    arestas(g)
  }

  for (const p of m.placas) {
    for (const q of p.contorno) {
      minX = Math.min(minX, q.x)
      maxX = Math.max(maxX, q.x)
      minY = Math.min(minY, q.y)
      maxY = Math.max(maxY, q.y)
    }
    const T0 = p.espessura
    const pg = new T.Group()
    pg.position.z = p.z0 ?? 0
    grupo.add(pg)
    alvo = pg
    topoZ = Math.max(topoZ, T0 + (p.z0 ?? 0))
    const cx0 = Math.min(...p.contorno.map((q) => q.x))
    const cx1 = Math.max(...p.contorno.map((q) => q.x))
    const cy0 = Math.min(...p.contorno.map((q) => q.y))
    const cy1 = Math.max(...p.contorno.map((q) => q.y))

    // Acabamento: só o contorno externo, nos lados escolhidos (a borda do furo da cuba fica reta)
    const r = p.borda > 0 && T0 > 6 ? Math.min(T0 / 3, 8) : 0
    const dist = p.contorno.map((a, i) => {
      if (!r) return 0
      const b = p.contorno[(i + 1) % p.contorno.length]
      if (p.bordaLados.length >= 4) return r
      const horiz = Math.abs(a.y - b.y) < 0.5
      const vert = Math.abs(a.x - b.x) < 0.5
      const sel =
        (horiz && Math.abs(a.y - cy0) < 0.5 && p.bordaLados.includes('f')) ||
        (horiz && Math.abs(a.y - cy1) < 0.5 && p.bordaLados.includes('t')) ||
        (vert && Math.abs(a.x - cx0) < 0.5 && p.bordaLados.includes('e')) ||
        (vert && Math.abs(a.x - cx1) < 0.5 && p.bordaLados.includes('d'))
      return sel ? r : 0
    })
    const temBorda = dist.some((d) => d > 0)
    const rr = temBorda ? r : 0

    // Bacia esculpida: a boca vira furo nas camadas de cima e as paredes inclinadas descem até o fundo
    const esc = p.bacia?.tipo === 'esculpida' ? p.bacia : null
    // Bacia mais funda que a pedra: a boca atravessa o tampo e um bloco abaixo segura o fundo
    const atravessa = !!esc && esc.prof > T0 - 3
    const pb = esc ? (atravessa ? T0 : esc.prof) : 0
    const hAlto = Math.max(pb, rr)

    const costuras = [T0 - rr, T0 - pb, 6].filter((z) => z > 0.01 && z < T0 - 0.01)
    const camada = (cont: { x: number; y: number }[], holes: { x: number; y: number }[][], z0: number, depth: number) => {
      if (depth <= 0.01) return
      const g = new T.ExtrudeGeometry(forma(cont, holes), { depth, bevelEnabled: false, curveSegments: 40 })
      g.translate(0, 0, z0)
      solido(g, matPedra, true, costuras)
    }
    const comBoca = esc ? [...p.furos, p.bacia!.boca] : p.furos
    const furosCorpo = atravessa ? comBoca : p.furos
    // Pingadeira: friso de 8 x 6 mm na face de baixo, atravessando a peça (só em peça sem furos)
    const gr = p.pingadeiraY !== undefined && furosCorpo.length === 0 && T0 > 14 ? 6 : 0
    if (gr > 0) {
      const y = p.pingadeiraY!
      camada(p.contorno, furosCorpo, gr, T0 - hAlto - gr)
      for (const caixaBaixo of [
        { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: y - 4 },
        { minX: -1e9, maxX: 1e9, minY: y + 4, maxY: 1e9 },
      ]) {
        const metade = recortarNaCaixa(p.contorno, caixaBaixo)
        if (metade.length >= 3) camada(metade, [], 0, gr)
      }
    } else camada(p.contorno, furosCorpo, 0, T0 - hAlto)
    if (pb > rr) camada(p.contorno, comBoca, T0 - pb, pb - rr)
    if (rr > 0) {
      const topo = anelDeslocado(p.contorno, dist)
      camada(topo, comBoca, T0 - rr, rr)
      const n = p.borda === 1 ? 6 : 1
      loft(
        Array.from({ length: n + 1 }, (_, k) => {
          const th = (k / n) * (Math.PI / 2)
          return { pts: anelDeslocado(p.contorno, dist.map((d) => d * (1 - Math.cos(th)))), z: T0 - rr + rr * Math.sin(th) }
        }),
        matPedraDupla,
      )
    }
    if (esc) {
      const fundo = esc.fundo ?? esc.boca
      const prof = esc.prof
      loft([{ pts: esc.boca, z: T0 }, { pts: fundo, z: T0 - prof }], matEsculpida)
      if (atravessa) {
        // Bloco sob o tampo, em volta da bacia, e chapa de fechamento embaixo do fundo
        const base = T0 - prof - 15
        const anel = new T.ExtrudeGeometry(forma(esc.boca, [fundo]), { depth: -base, bevelEnabled: false })
        anel.translate(0, 0, base)
        solido(anel, matPedra, false)
        const tampa = new T.ExtrudeGeometry(forma(fundo, []), { depth: 15, bevelEnabled: false })
        tampa.translate(0, 0, base)
        solido(tampa, matPedra, false)
      }
      const piso = new T.ShapeGeometry(forma(fundo, []))
      piso.translate(0, 0, T0 - prof)
      const mp = new T.Mesh(piso, matEsculpida)
      mp.receiveShadow = !ocultas
      alvo.add(mp)
      arestas(piso)
      const c = centroDe(esc.boca)
      rotulos.push({ txt: `cuba ${Math.round(prof)}`, x: c.x, y: c.y, z: T0 - prof + 40 })
      profMax = Math.max(profMax, prof)
    }

    // Cuba de apoio: vasilha de porcelana sobre a pedra
    if (p.bacia && p.bacia.tipo !== 'esculpida') {
      const alt = p.bacia.prof
      const z0 = p.bacia.tipo === 'apoio' ? T0 : T0 - alt // semi-encaixe: a boca fica rente ao topo da pedra
      const parede = 12
      const interno = anelDeslocado(p.bacia.boca, p.bacia.boca.map(() => parede))
      const paredes = new T.ExtrudeGeometry(forma(p.bacia.boca, [interno]), { depth: alt, bevelEnabled: false, curveSegments: 40 })
      paredes.translate(0, 0, z0)
      const fundoV = new T.ExtrudeGeometry(forma(p.bacia.boca, []), { depth: 14, bevelEnabled: false, curveSegments: 40 })
      fundoV.translate(0, 0, z0)
      for (const g of [paredes, fundoV]) {
        const mv = new T.Mesh(g, matPorcelana)
        mv.castShadow = !ocultas
        mv.receiveShadow = !ocultas
        alvo.add(mv)
        arestas(g)
      }
      const c = centroDe(p.bacia.boca)
      rotulos.push({ txt: `cuba ${Math.round(alt)}`, x: c.x, y: c.y, z: z0 + alt + 30 })
      topoZ = Math.max(topoZ, z0 + alt)
    }

    // Bacia da cuba recortada (embutir, sobrepor...): paredes e fundo, vistos por dentro
    for (const cuba of p.cubas) {
      const g = new T.ExtrudeGeometry(forma(cuba.contorno, []), { depth: cuba.prof, bevelEnabled: false, curveSegments: 40 })
      g.translate(0, 0, T0 - cuba.prof)
      const malha = new T.Mesh(g, matBacia)
      malha.receiveShadow = !ocultas
      alvo.add(malha)
      arestas(g)
      profMax = Math.max(profMax, cuba.prof)
      const c = centroDe(cuba.contorno)
      rotulos.push({ txt: `cuba ${Math.round(cuba.prof)}`, x: c.x, y: c.y, z: T0 - cuba.prof + 40 })
    }

    // Saias penduradas sob o tampo
    for (const s of p.saias) {
      const g = new T.ExtrudeGeometry(forma([{ x: s.x0, y: s.y0 }, { x: s.x1, y: s.y0 }, { x: s.x1, y: s.y1 }, { x: s.x0, y: s.y1 }], []), {
        depth: s.altura,
        bevelEnabled: false,
      })
      g.translate(0, 0, -s.altura)
      solido(g, matSaia)
    }

    // Área molhada: chapa azul translúcida logo acima do tampo
    for (const z of p.molhadas) {
      const g = new T.ShapeGeometry(forma(z.contorno, z.furos))
      g.translate(0, 0, p.espessura + 0.6)
      alvo.add(
        new T.Mesh(
          g,
          new T.MeshBasicMaterial({ color: COR_MOLHADA, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, visible: !aramado }),
        ),
      )
    }
    // Profundidades e espessuras da peça, em mm
    if (rotulosPeca < 6) {
      rotulosPeca++
      const rx = Math.min(...p.contorno.map((q) => q.x))
      const ry = Math.max(...p.contorno.map((q) => q.y))
      rotulos.push({ txt: `esp. ${Math.round(T0)}`, x: rx, y: ry, z: T0 + (p.z0 ?? 0) + 25 })
    }
    alvo = grupo
  }

  // Desenhos livres abertos: linha (altura 0) ou parede (altura > 0) a partir da elevação
  const matTraco = new L.LineMaterial({ color: 0x1d4ed8, linewidth: 1.6, depthTest: !aramado })
  linhasMat.push(matTraco)
  for (const t of m.tracos) {
    for (const q of t.pts) {
      minX = Math.min(minX, q.x)
      maxX = Math.max(maxX, q.x)
      minY = Math.min(minY, q.y)
      maxY = Math.max(maxY, q.y)
    }
    topoZ = Math.max(topoZ, t.z0 + t.altura)
    if (t.altura > 0) {
      loft([{ pts: t.pts, z: t.z0 }, { pts: t.pts, z: t.z0 + t.altura }], matPedraDupla, false)
      rotulos.push({ txt: `h ${Math.round(t.altura)}`, x: t.pts[0].x, y: t.pts[0].y, z: t.z0 + t.altura + 25 })
    } else {
      const out: number[] = []
      for (let i = 0; i + 1 < t.pts.length; i++) out.push(t.pts[i].x, t.pts[i].y, t.z0, t.pts[i + 1].x, t.pts[i + 1].y, t.z0)
      if (out.length) {
        const g = new L.LineSegmentsGeometry()
        g.setPositions(out)
        grupo.add(new L.LineSegments2(g, matTraco))
      }
    }
  }

  // Nicho: laterais, topo, base e prateleiras em pé, e a parede ao fundo
  for (const c of m.caixas) {
    const g = new T.ExtrudeGeometry(forma([{ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y0 }, { x: c.x1, y: c.y1 }, { x: c.x0, y: c.y1 }], []), {
      depth: c.z1 - c.z0,
      bevelEnabled: false,
    })
    g.translate(0, 0, c.z0)
    solido(g, c.parede ? matParede : matPedra, !c.parede)
    if (!c.parede) rotulos.push({ txt: `esp. ${Math.round(Math.min(c.x1 - c.x0, c.z1 - c.z0))}`, x: c.x0, y: c.y0, z: c.z1 + 20 })
    minX = Math.min(minX, c.x0)
    maxX = Math.max(maxX, c.x1)
    minY = Math.min(minY, c.y0)
    if (!c.parede) maxY = Math.max(maxY, c.y1)
    topoZ = Math.max(topoZ, c.z1)
  }

  const caixa = new T.Box3().setFromObject(grupo)
  const centro = caixa.getCenter(new T.Vector3())
  const tam = caixa.getSize(new T.Vector3())
  const raio = Math.max(tam.x, tam.y, tam.z, 100) / 2

  // Cotas em mm: largura, profundidade, espessura e profundidade da cuba
  if (typeof document !== 'undefined' && Number.isFinite(minX)) {
    const linhaCota = new T.LineBasicMaterial({ color: 0x0f766e, depthTest: false })
    const seg = (a: [number, number, number], b: [number, number, number]) => {
      const l = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(...a), new T.Vector3(...b)]), linhaCota)
      l.renderOrder = 9
      grupo.add(l)
    }
    const f = raio * 0.18
    const lab = (txt: string, x: number, y: number, z: number) => {
      const s = etiqueta(T, txt, raio * 0.5)
      s.position.set(x, y, z)
      grupo.add(s)
    }
    const r = (n: number) => String(Math.round(n))
    seg([minX, minY - f, 0], [maxX, minY - f, 0])
    seg([minX, minY - f * 0.6, 0], [minX, minY - f * 1.2, 0])
    seg([maxX, minY - f * 0.6, 0], [maxX, minY - f * 1.2, 0])
    lab(r(maxX - minX), (minX + maxX) / 2, minY - f * 1.5, 0)
    seg([maxX + f, minY, 0], [maxX + f, maxY, 0])
    seg([maxX + f * 0.6, minY, 0], [maxX + f * 1.2, minY, 0])
    seg([maxX + f * 0.6, maxY, 0], [maxX + f * 1.2, maxY, 0])
    lab(r(maxY - minY), maxX + f * 1.5, (minY + maxY) / 2, 0)
    for (const t of rotulos) lab(t.txt, t.x, t.y, t.z)
    if (m.caixas.length) lab(`altura ${r(topoZ)}`, minX - f * 1.1, minY, topoZ / 2)
    const saiaMax = Math.max(0, ...m.placas.flatMap((p) => p.saias.map((s) => s.altura)))
    if (saiaMax > 0) {
      const s = m.placas.flatMap((p) => p.saias)[0]
      lab(`saia ${r(saiaMax)}`, minX - f * 1.1, s.y0, -saiaMax / 2)
    }
  }

  const caixaTotal = new T.Box3().setFromObject(grupo)
  if (caixaTotal.isEmpty()) caixaTotal.copy(caixa)

  // Luzes: ambiente suave + sol com sombra + contraluz (nas linhas ocultas e no aramado não precisam)
  cena.add(new T.HemisphereLight(0xffffff, 0xcbd5e1, 1.0))
  const sol = new T.DirectionalLight(0xffffff, 2.2)
  sol.position.set(centro.x - raio * 2, centro.y + raio * 4, centro.z + raio * 3)
  sol.target.position.copy(centro)
  sol.castShadow = !ocultas
  sol.shadow.mapSize.set(2048, 2048)
  const sc = sol.shadow.camera
  sc.left = -raio * 3
  sc.right = raio * 3
  sc.top = raio * 3
  sc.bottom = -raio * 3
  sc.near = 1
  sc.far = raio * 14
  sol.shadow.bias = -0.0005
  cena.add(sol, sol.target)
  const luz2 = new T.DirectionalLight(0xffffff, 0.7)
  luz2.position.set(centro.x + raio * 3, centro.y + raio, centro.z - raio * 2)
  cena.add(luz2)

  // Chão claro que só recebe sombra (a peça "flutua" a 0 e a sombra cai no chão)
  const piso = new T.Mesh(new T.PlaneGeometry(raio * 40, raio * 40), new T.ShadowMaterial({ opacity: 0.22 }))
  piso.rotation.x = -Math.PI / 2
  piso.position.set(centro.x, caixa.min.y - raio * 0.04, centro.z)
  piso.receiveShadow = true
  if (!ocultas) cena.add(piso)
  const grade = new T.GridHelper(Math.ceil((raio * 6) / 500) * 500, Math.ceil((raio * 6) / 500) * 2, 0xcbd5e1, 0xe2e8f0)
  grade.position.set(centro.x, caixa.min.y - raio * 0.04 - 0.5, centro.z)
  if (!ocultas) cena.add(grade)

  return { cena, linhas: linhasMat, centro, raio, caixa: caixaTotal }
}

export type Vista = 'iso' | 'superior' | 'frontal' | 'direita' | 'esquerda'

/** Direção (do centro para a câmera) de cada vista, no mundo 3D (Y é a altura; a frente da peça olha para +Z). */
const DIRECAO: Record<Vista, [number, number, number]> = {
  iso: [0.55, 0.7, 0.95],
  superior: [0, 1, 0.03],
  frontal: [0, 0.04, 1],
  direita: [1, 0.04, 0],
  esquerda: [-1, 0.04, 0],
}

/** Os 8 cantos da caixa, em coordenadas do mundo. */
function cantos(T: Three, caixa: THREE.Box3) {
  const { min, max } = caixa
  const out: THREE.Vector3[] = []
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) out.push(new T.Vector3(x, y, z))
  return out
}

/**
 * Posiciona a câmera (perspectiva ou ortográfica) olhando o centro da peça, na vista pedida, já afastada o
 * bastante para que a peça inteira, com cotas e rótulos, apareça sem cortes.
 */
export function posicionarCamera(
  T: Three,
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
  c: Cena,
  vista: Vista = 'iso',
) {
  const dir = new T.Vector3(...DIRECAO[vista]).normalize()
  const centro = c.caixa.getCenter(new T.Vector3())
  camera.position.copy(centro).addScaledVector(dir, c.raio * 2.7)
  camera.up.set(0, 1, 0)
  camera.lookAt(centro)
  camera.updateMatrixWorld()
  // Eixos da câmera
  const dirote = dir.clone()
  const dir_dir = new T.Vector3().crossVectors(camera.up, dirote).normalize() // direita
  const cima = new T.Vector3().crossVectors(dirote, dir_dir).normalize()
  const margem = 1.1
  let d = c.raio * 2.7
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const pc = camera as THREE.PerspectiveCamera
    const tanV = Math.tan((pc.fov * Math.PI) / 360)
    const tanH = tanV * pc.aspect
    d = 0
    for (const q of cantos(T, c.caixa)) {
      const v = q.sub(centro)
      const prof = v.dot(dirote)
      d = Math.max(d, (Math.abs(v.dot(dir_dir)) * margem) / tanH + prof, (Math.abs(v.dot(cima)) * margem) / tanV + prof)
    }
    d = Math.max(d, c.raio * 0.5)
    camera.position.copy(centro).addScaledVector(dirote, d)
  } else {
    const oc = camera as THREE.OrthographicCamera
    let mx = 1
    let my = 1
    for (const q of cantos(T, c.caixa)) {
      const v = q.sub(centro)
      mx = Math.max(mx, Math.abs(v.dot(dir_dir)))
      my = Math.max(my, Math.abs(v.dot(cima)))
    }
    const meiaW = (oc.right - oc.left) / 2
    const meiaH = (oc.top - oc.bottom) / 2
    oc.zoom = Math.min(meiaW / (mx * margem), meiaH / (my * margem))
  }
  camera.near = Math.max(1, c.raio / 50)
  camera.far = c.raio * 80
  camera.lookAt(centro)
  camera.updateProjectionMatrix()
  return centro
}

/** Imagem PNG (data URL) da cena, ou null se o navegador não tiver WebGL. */
export async function imagemDaCena(m: Modelo3D, w: number, h: number, estilo: Estilo = 'real'): Promise<string | null> {
  const { T, L } = await carregar3d()
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  let r: THREE.WebGLRenderer
  try {
    r = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  } catch {
    return null
  }
  try {
    prepararRenderer(T, r)
    r.setSize(w, h, false)
    const c = criarCena(T, L, m, estilo)
    ajustarLinhas(c, w, h, 1.4)
    const cam = new T.PerspectiveCamera(35, w / h)
    posicionarCamera(T, cam, c)
    r.render(c.cena, cam)
    return canvas.toDataURL('image/png')
  } finally {
    r.dispose()
  }
}

/** Escalas de desenho comuns (1:N). */
const ESCALAS = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 500]

/**
 * Imagem ortográfica (sem perspectiva) feita para caber numa área de wMm × hMm no papel, numa escala 1:N
 * padrão (a maior que ainda deixa a peça inteira, com cotas, dentro da área). Devolve também o N.
 */
export async function imagemEscalada(
  m: Modelo3D,
  wMm: number,
  hMm: number,
  estilo: Estilo = 'real',
  pxPorMm = 12,
): Promise<{ img: string; escala: number } | null> {
  const { T, L } = await carregar3d()
  if (typeof document === 'undefined') return null
  const w = Math.round(wMm * pxPorMm)
  const h = Math.round(hMm * pxPorMm)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  let r: THREE.WebGLRenderer
  try {
    r = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  } catch {
    return null
  }
  try {
    prepararRenderer(T, r)
    r.setSize(w, h, false)
    const c = criarCena(T, L, m, estilo)
    ajustarLinhas(c, w, h, 1.5)
    const cam = new T.OrthographicCamera(-1, 1, 1, -1)
    posicionarCamera(T, cam, c, 'iso') // posição e direção; o zoom é refeito abaixo
    // Extensão da peça na tela (em mm do modelo), para escolher a escala
    const dir = new T.Vector3(...DIRECAO.iso).normalize()
    const direita = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), dir).normalize()
    const cima = new T.Vector3().crossVectors(dir, direita).normalize()
    const centro = c.caixa.getCenter(new T.Vector3())
    let mx = 1
    let my = 1
    for (const q of cantos(T, c.caixa)) {
      const v = q.sub(centro)
      mx = Math.max(mx, Math.abs(v.dot(direita)))
      my = Math.max(my, Math.abs(v.dot(cima)))
    }
    const margem = 1.06
    const minimo = Math.max((2 * mx * margem) / wMm, (2 * my * margem) / hMm)
    const escala = ESCALAS.find((n) => n >= minimo) ?? Math.ceil(minimo)
    cam.left = (-wMm * escala) / 2
    cam.right = (wMm * escala) / 2
    cam.top = (hMm * escala) / 2
    cam.bottom = (-hMm * escala) / 2
    cam.zoom = 1
    cam.near = Math.max(1, c.raio / 50)
    cam.far = c.raio * 80
    cam.lookAt(centro)
    cam.updateProjectionMatrix()
    r.render(c.cena, cam)
    return { img: canvas.toDataURL('image/png'), escala }
  } finally {
    r.dispose()
  }
}
