import type { Desenho, Entidade, Folha, GrupoPeca, Ponto } from '../types'

// Tudo que vem de arquivo ou do banco é tratado como "não confiável":
// só entra no desenho o que tem o formato certo, para um arquivo ruim não quebrar o editor.

const MAX_ENTIDADES = 50000
const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e9
const txt = (x: unknown, max = 500): string => (typeof x === 'string' ? x.slice(0, max) : '')
const obj = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null

function ponto(x: unknown): Ponto | null {
  const o = obj(x)
  return o && ok(o.x) && ok(o.y) ? { x: o.x, y: o.y } : null
}

function grupo(x: unknown): GrupoPeca | undefined {
  const o = obj(x)
  if (!o || typeof o.id !== 'string' || typeof o.nome !== 'string') return undefined
  const criterio = Array.isArray(o.criterio)
    ? o.criterio.filter((c): c is string => typeof c === 'string' && c.trim() !== '').map((c) => c.slice(0, 80)).slice(0, 12)
    : []
  const t = obj(o.tridi)
  let tridi: GrupoPeca['tridi']
  if (t && ok(t.espessura) && t.espessura > 0 && t.espessura < 1000) {
    const sa = obj(t.saia)
    const saia =
      sa && ok(sa.altura) && sa.altura > 0 && sa.altura < 5000 && ok(sa.esp) && sa.esp > 0 && sa.esp < 1000 && typeof sa.lados === 'string'
        ? { altura: sa.altura, esp: sa.esp, lados: sa.lados.replace(/[^fted]/g, '').slice(0, 4) }
        : undefined
    const cubaProf = ok(t.cubaProf) && t.cubaProf > 0 && t.cubaProf < 2000 ? t.cubaProf : undefined
    const borda = t.borda === 1 || t.borda === 2 ? t.borda : undefined
    const bordaLados = typeof t.bordaLados === 'string' ? t.bordaLados.replace(/[^fted]/g, '').slice(0, 4) : ''
    const ba = obj(t.bacia)
    const bacia =
      ba && (ba.tipo === 'apoio' || ba.tipo === 'esculpida' || ba.tipo === 'semi') && ok(ba.prof) && ba.prof > 0 && ba.prof < 2000
        ? { tipo: ba.tipo as 'apoio' | 'esculpida' | 'semi', prof: ba.prof }
        : undefined
    const pingadeira = ok(t.pingadeira) && t.pingadeira > 0 && t.pingadeira < 5000 ? t.pingadeira : undefined
    const es = obj(t.espelho)
    const espelho = es && ok(es.altura) && es.altura > 0 && es.altura < 5000 && ok(es.esp) && es.esp > 0 && es.esp < 1000 ? { altura: es.altura, esp: es.esp } : undefined
    const ni = obj(t.nicho)
    const nicho =
      ni && [ni.L, ni.H, ni.e, ni.D, ni.t].every((q) => ok(q) && q > 0 && q < 20000) && ok(ni.n) && ni.n >= 0 && ni.n <= 20
        ? { L: ni.L as number, H: ni.H as number, e: ni.e as number, D: ni.D as number, t: ni.t as number, n: Math.round(ni.n as number) }
        : undefined
    tridi = {
      espessura: t.espessura,
      ...(nicho ? { nicho } : {}),
      ...(espelho ? { espelho } : {}),
      ...(pingadeira ? { pingadeira } : {}),
      ...(saia && saia.lados ? { saia } : {}),
      ...(cubaProf ? { cubaProf } : {}),
      ...(borda ? { borda, bordaLados: bordaLados || 'ftde' } : {}),
      ...(bacia ? { bacia } : {}),
    }
  }
  return { id: o.id.slice(0, 100), nome: o.nome.slice(0, 200), ...(criterio.length ? { criterio } : {}), ...(tridi ? { tridi } : {}) }
}

function entidade(x: unknown): Entidade | null {
  const o = obj(x)
  if (!o) return null
  const id = typeof o.id === 'string' && o.id ? o.id.slice(0, 100) : crypto.randomUUID()
  const peca = grupo(o.peca)
  // A zona só vale para retângulo e polígono fechado
  const podeZona = o.tipo === 'retangulo' || (o.tipo === 'polilinha' && o.fechada === true)
  const base: { id: string; peca?: GrupoPeca; zona?: 'molhada'; cuba?: 'boca' | 'fundo'; altura3d?: number; elev3d?: number } = { id }
  if (peca) base.peca = peca
  if (podeZona && o.zona === 'molhada') base.zona = 'molhada'
  if (ok(o.altura3d) && o.altura3d >= 0 && o.altura3d <= 100000) base.altura3d = o.altura3d
  if (ok(o.elev3d) && Math.abs(o.elev3d) <= 100000) base.elev3d = o.elev3d
  if ((o.tipo === 'linha' || o.tipo === 'arco') && (o.cuba === 'boca' || o.cuba === 'fundo')) base.cuba = o.cuba

  switch (o.tipo) {
    case 'linha': {
      const a = ponto(o.inicio)
      const b = ponto(o.fim)
      return a && b ? { ...base, tipo: 'linha', inicio: a, fim: b } : null
    }
    case 'retangulo': {
      const a = ponto(o.canto1)
      const b = ponto(o.canto2)
      return a && b ? { ...base, tipo: 'retangulo', canto1: a, canto2: b } : null
    }
    case 'circulo': {
      const c = ponto(o.centro)
      return c && ok(o.raio) && o.raio > 0 ? { ...base, tipo: 'circulo', centro: c, raio: o.raio } : null
    }
    case 'polilinha': {
      if (!Array.isArray(o.pontos) || o.pontos.length < 2) return null
      const pontos = o.pontos.map(ponto)
      if (pontos.some((p) => p === null)) return null
      return {
        ...base,
        tipo: 'polilinha',
        pontos: pontos as Ponto[],
        fechada: o.fechada === true && pontos.length >= 3,
      }
    }
    case 'arco': {
      const c = ponto(o.centro)
      return c && ok(o.raio) && o.raio > 0 && ok(o.anguloInicio) && ok(o.anguloFim)
        ? { ...base, tipo: 'arco', centro: c, raio: o.raio, anguloInicio: o.anguloInicio, anguloFim: o.anguloFim }
        : null
    }
    case 'cota': {
      const a = ponto(o.p1)
      const b = ponto(o.p2)
      return a && b && ok(o.offset) ? { ...base, tipo: 'cota', p1: a, p2: b, offset: o.offset } : null
    }
    case 'texto': {
      const pos = ponto(o.pos)
      const t = txt(o.texto, 200)
      return pos && t.trim() && ok(o.altura) && o.altura > 0 && o.altura < 100000
        ? { ...base, tipo: 'texto', pos, texto: t, altura: o.altura, ...(ok(o.angulo) && o.angulo % 360 !== 0 ? { angulo: ((o.angulo % 360) + 360) % 360 } : {}) }
        : null
    }
    default:
      return null
  }
}

/** Converte um objeto qualquer em Desenho válido (campos que faltam ganham valor padrão). */
export function normalizarDesenho(x: unknown): Desenho | null {
  const o = obj(x)
  if (!o || !Array.isArray(o.entidades)) return null

  const entidades = o.entidades
    .slice(0, MAX_ENTIDADES)
    .map(entidade)
    .filter((e): e is Entidade => e !== null)

  const folha: Folha = o.folha === 'A4' || o.folha === 'A3' ? o.folha : 'nenhuma'

  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 100) : crypto.randomUUID(),
    nome: txt(o.nome, 200) || 'Sem nome',
    marmoraria: txt(o.marmoraria),
    cliente: txt(o.cliente),
    clienteId: txt(o.clienteId, 100),
    orcamentoId: txt(o.orcamentoId, 100),
    pedido: txt(o.pedido, 100),
    material: txt(o.material),
    observacoes: txt(o.observacoes, 5000),
    escala: ok(o.escala) && o.escala > 0 && o.escala <= 1000 ? o.escala : 10,
    folha,
    entidades,
  }
}

/** Projeto "em branco": ainda sem desenho e sem nenhum dado preenchido (não vale a pena salvar). */
export function ehPristino(d: Desenho): boolean {
  return (
    d.entidades.length === 0 &&
    d.nome === 'Novo desenho' &&
    !d.marmoraria &&
    !d.cliente &&
    !d.pedido &&
    !d.material &&
    !d.observacoes
  )
}
