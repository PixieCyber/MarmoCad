// Modelo de dados do MarmoCAD.
// Regra: todas as coordenadas e medidas ficam em MILÍMETROS (nunca pixels).
// O eixo Y do desenho cresce para CIMA, como no CAD.

export type Ponto = { x: number; y: number }

type Base = { id: string }

export type Linha = Base & {
  tipo: 'linha'
  inicio: Ponto
  fim: Ponto
}

export type Retangulo = Base & {
  tipo: 'retangulo'
  canto1: Ponto
  canto2: Ponto
}

export type Circulo = Base & {
  tipo: 'circulo'
  centro: Ponto
  raio: number
}

export type Entidade = Linha | Retangulo | Circulo

export type Desenho = {
  id: string
  nome: string
  marmoraria: string
  clienteId: string
  pedido: string
  /** Escala de impressão: 10 significa 1:10 */
  escala: number
  entidades: Entidade[]
}

export function novoDesenho(): Desenho {
  return {
    id: crypto.randomUUID(),
    nome: 'Novo desenho',
    marmoraria: '',
    clienteId: '',
    pedido: '',
    escala: 10,
    entidades: [],
  }
}
