import type * as THREE from 'three'
import type { Modelo3D } from './modelo3d'

type Three = typeof import('three')

const COR_PEDRA = 0xe5e1d8
const COR_SAIA = 0xcfc9bc
const COR_MOLHADA = 0x2f7df6

export type Cena = {
  cena: THREE.Scene
  /** Centro e tamanho da caixa que envolve tudo (mm, já em coordenadas do mundo 3D) */
  centro: THREE.Vector3
  raio: number
}

/** Monta a cena 3D: plano da planta no chão (X, Z) e a altura em Y. Planta (x, y) vira (x, -y). */
export function criarCena(T: Three, m: Modelo3D): Cena {
  const cena = new T.Scene()
  cena.background = new T.Color(0xf8fafc)
  const grupo = new T.Group()
  grupo.rotation.x = -Math.PI / 2 // trabalhamos em (x, y, z-para-cima) e giramos tudo uma vez
  cena.add(grupo)

  const contornoLinha = new T.LineBasicMaterial({ color: 0x334155 })
  const forma = (pts: { x: number; y: number }[], furos: { x: number; y: number }[][]) => {
    const s = new T.Shape(pts.map((p) => new T.Vector2(p.x, p.y)))
    for (const f of furos) s.holes.push(new T.Path(f.map((p) => new T.Vector2(p.x, p.y))))
    return s
  }
  const solido = (geo: THREE.BufferGeometry, cor: number) => {
    const malha = new T.Mesh(geo, new T.MeshStandardMaterial({ color: cor, roughness: 0.55, metalness: 0.05 }))
    const arestas = new T.LineSegments(new T.EdgesGeometry(geo, 35), contornoLinha)
    grupo.add(malha, arestas)
    return malha
  }

  for (const p of m.placas) {
    // Tampo: de z = 0 até z = espessura
    solido(new T.ExtrudeGeometry(forma(p.contorno, p.furos), { depth: p.espessura, bevelEnabled: false, curveSegments: 32 }), COR_PEDRA)
    // Saias penduradas sob o tampo
    for (const s of p.saias) {
      const g = new T.ExtrudeGeometry(forma([{ x: s.x0, y: s.y0 }, { x: s.x1, y: s.y0 }, { x: s.x1, y: s.y1 }, { x: s.x0, y: s.y1 }], []), {
        depth: s.altura,
        bevelEnabled: false,
      })
      g.translate(0, 0, -s.altura)
      solido(g, COR_SAIA)
    }
    // Área molhada: chapa azul translúcida logo acima do tampo
    for (const z of p.molhadas) {
      const g = new T.ShapeGeometry(forma(z.contorno, z.furos))
      g.translate(0, 0, p.espessura + 0.6)
      grupo.add(
        new T.Mesh(
          g,
          new T.MeshBasicMaterial({ color: COR_MOLHADA, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        ),
      )
    }
  }

  cena.add(new T.AmbientLight(0xffffff, 1.1))
  const sol = new T.DirectionalLight(0xffffff, 1.6)
  sol.position.set(-1500, 3000, 2500)
  cena.add(sol)
  const luz2 = new T.DirectionalLight(0xffffff, 0.6)
  luz2.position.set(2500, 1200, -1500)
  cena.add(luz2)

  const caixa = new T.Box3().setFromObject(grupo)
  const centro = caixa.getCenter(new T.Vector3())
  const tam = caixa.getSize(new T.Vector3())
  const raio = Math.max(tam.x, tam.y, tam.z, 100) / 2

  // Chão: grade discreta logo abaixo da peça
  const chao = new T.GridHelper(Math.ceil((raio * 5) / 500) * 500, Math.ceil((raio * 5) / 500) * 2, 0xcbd5e1, 0xe2e8f0)
  chao.position.set(centro.x, caixa.min.y - 1, centro.z)
  cena.add(chao)

  return { cena, centro, raio }
}

/** Câmera em perspectiva olhando a peça de cima, pela frente e pela direita. */
export function posicionarCamera(T: Three, camera: THREE.PerspectiveCamera, c: Cena) {
  const d = c.raio * 3.2
  camera.position.set(c.centro.x + d * 0.55, c.centro.y + d * 0.75, c.centro.z + d * 0.95)
  camera.near = Math.max(1, c.raio / 50)
  camera.far = c.raio * 60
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
