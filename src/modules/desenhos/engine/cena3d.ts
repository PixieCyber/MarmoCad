import type * as THREE from 'three'
import type { Modelo3D } from './modelo3d'

type Three = typeof import('three')

const COR_MOLHADA = 0x2f7df6

export type Cena = {
  cena: THREE.Scene
  /** Centro e tamanho da caixa que envolve tudo (mm, já em coordenadas do mundo 3D) */
  centro: THREE.Vector3
  raio: number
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

/** Monta a cena 3D: plano da planta no chão (X, Z) e a altura em Y. Planta (x, y) vira (x, -y). */
export function criarCena(T: Three, m: Modelo3D): Cena {
  const cena = new T.Scene()
  cena.background = new T.Color(0xf1f5f9)
  const grupo = new T.Group()
  grupo.rotation.x = -Math.PI / 2 // trabalhamos em (x, y, z-para-cima) e giramos tudo uma vez
  cena.add(grupo)

  const cores = corDaPedra(m.material)
  const tex = texturaPedra(T, cores.pedra)
  const texSaia = texturaPedra(T, cores.saia)
  if (tex) tex.repeat.set(1 / 400, 1 / 400)
  if (texSaia) texSaia.repeat.set(1 / 400, 1 / 400)

  const matPedra = new T.MeshStandardMaterial({ color: tex ? 0xffffff : cores.pedra, map: tex, roughness: 0.32, metalness: 0.08 })
  const matSaia = new T.MeshStandardMaterial({ color: texSaia ? 0xffffff : cores.saia, map: texSaia, roughness: 0.4, metalness: 0.05 })
  const matBacia = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15, metalness: 0.1, side: T.BackSide })
  const contornoLinha = new T.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.45 })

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
  const solido = (geo: THREE.BufferGeometry, mat: THREE.Material, arestas = true) => {
    uvMundo(geo)
    const malha = new T.Mesh(geo, mat)
    malha.castShadow = true
    malha.receiveShadow = true
    grupo.add(malha)
    if (arestas) grupo.add(new T.LineSegments(new T.EdgesGeometry(geo, 40), contornoLinha))
  }

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let topoZ = 0
  let baixoZ = 0
  let profMax = 0

  for (const p of m.placas) {
    for (const q of p.contorno) {
      minX = Math.min(minX, q.x)
      maxX = Math.max(maxX, q.x)
      minY = Math.min(minY, q.y)
      maxY = Math.max(maxY, q.y)
    }
    topoZ = Math.max(topoZ, p.espessura)
    // Acabamento da borda: bolea ou chanfra o tampo (o contorno externo fica no lugar)
    const raioBorda = Math.min(p.espessura / 3, 8)
    const bev = p.borda > 0 && p.espessura > 6
    const tampo = new T.ExtrudeGeometry(forma(p.contorno, p.furos), {
      depth: bev ? p.espessura - 2 * raioBorda : p.espessura,
      bevelEnabled: bev,
      bevelThickness: raioBorda,
      bevelSize: raioBorda,
      bevelOffset: -raioBorda,
      bevelSegments: p.borda === 1 ? 5 : 1,
      curveSegments: 40,
    })
    if (bev) tampo.translate(0, 0, raioBorda)
    solido(tampo, matPedra, p.borda === 0)

    // Bacia da cuba: paredes e fundo, vistos por dentro
    for (const cuba of p.cubas) {
      const g = new T.ExtrudeGeometry(forma(cuba.contorno, []), { depth: cuba.prof, bevelEnabled: false, curveSegments: 40 })
      g.translate(0, 0, p.espessura - cuba.prof)
      const malha = new T.Mesh(g, matBacia)
      malha.receiveShadow = true
      grupo.add(malha)
      grupo.add(new T.LineSegments(new T.EdgesGeometry(g, 40), contornoLinha))
      baixoZ = Math.min(baixoZ, p.espessura - cuba.prof)
      profMax = Math.max(profMax, cuba.prof)
    }

    // Saias penduradas sob o tampo
    for (const s of p.saias) {
      const g = new T.ExtrudeGeometry(forma([{ x: s.x0, y: s.y0 }, { x: s.x1, y: s.y0 }, { x: s.x1, y: s.y1 }, { x: s.x0, y: s.y1 }], []), {
        depth: s.altura,
        bevelEnabled: false,
      })
      g.translate(0, 0, -s.altura)
      solido(g, matSaia)
      baixoZ = Math.min(baixoZ, -s.altura)
    }

    // Área molhada: chapa azul translúcida logo acima do tampo
    for (const z of p.molhadas) {
      const g = new T.ShapeGeometry(forma(z.contorno, z.furos))
      g.translate(0, 0, p.espessura + 0.6)
      grupo.add(
        new T.Mesh(
          g,
          new T.MeshBasicMaterial({ color: COR_MOLHADA, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        ),
      )
    }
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
    if (profMax > 0) {
      const c = m.placas.find((p) => p.cubas.length > 0)!.cubas[0]
      const cx = c.contorno.reduce((s, q) => s + q.x, 0) / c.contorno.length
      const cy = c.contorno.reduce((s, q) => s + q.y, 0) / c.contorno.length
      lab(`cuba ${r(profMax)}`, cx, cy, topoZ - profMax + raio * 0.08)
    }
    const saiaMax = Math.max(0, ...m.placas.flatMap((p) => p.saias.map((s) => s.altura)))
    if (saiaMax > 0) {
      const s = m.placas.flatMap((p) => p.saias)[0]
      lab(`saia ${r(saiaMax)}`, minX - f * 1.1, s.y0, -saiaMax / 2)
    }
  }

  // Luzes: ambiente suave + sol com sombra + contraluz
  cena.add(new T.HemisphereLight(0xffffff, 0xcbd5e1, 1.0))
  const sol = new T.DirectionalLight(0xffffff, 2.2)
  sol.position.set(centro.x - raio * 2, centro.y + raio * 4, centro.z + raio * 3)
  sol.target.position.copy(centro)
  sol.castShadow = true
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
  cena.add(piso)
  const grade = new T.GridHelper(Math.ceil((raio * 6) / 500) * 500, Math.ceil((raio * 6) / 500) * 2, 0xcbd5e1, 0xe2e8f0)
  grade.position.set(centro.x, caixa.min.y - raio * 0.04 - 0.5, centro.z)
  cena.add(grade)

  void baixoZ
  return { cena, centro, raio }
}

/** Câmera em perspectiva olhando a peça de cima, pela frente e pela direita. */
export function posicionarCamera(T: Three, camera: THREE.PerspectiveCamera, c: Cena) {
  const d = c.raio * 2.7
  camera.position.set(c.centro.x + d * 0.55, c.centro.y + d * 0.7, c.centro.z + d * 0.95)
  camera.near = Math.max(1, c.raio / 50)
  camera.far = c.raio * 80
  camera.lookAt(c.centro)
  camera.updateProjectionMatrix()
  return new T.Vector3().copy(c.centro)
}

/** Imagem PNG (data URL) da cena, ou null se o navegador não tiver WebGL. */
export async function imagemDaCena(m: Modelo3D, w: number, h: number): Promise<string | null> {
  const T = await import('three')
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
    const c = criarCena(T, m)
    const cam = new T.PerspectiveCamera(35, w / h)
    posicionarCamera(T, cam, c)
    r.render(c.cena, cam)
    return canvas.toDataURL('image/png')
  } finally {
    r.dispose()
  }
}
