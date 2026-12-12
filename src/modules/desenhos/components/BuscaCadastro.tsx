import { useId, useMemo, useState } from 'react'

export type ItemBusca = { id: string; rotulo: string; sub?: string }

type Props = {
  rotulo: string
  placeholder: string
  itens: ItemBusca[]
  /** Id do item escolhido (vazio se nenhum) */
  valorId: string
  aoEscolher: (id: string) => void
  vazio?: string
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Caixa de busca com lista (aparece ao clicar ou digitar). Teclado: setas, Enter e Esc. */
export function BuscaCadastro({ rotulo, placeholder, itens, valorId, aoEscolher, vazio = 'Nada encontrado' }: Props) {
  const idLista = useId()
  const escolhido = itens.find((i) => i.id === valorId)
  const [consulta, setConsulta] = useState(escolhido?.rotulo ?? '')
  const [escolhaAnterior, setEscolhaAnterior] = useState(escolhido?.rotulo)
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)

  // quando a escolha muda por fora (ex.: desvincular), o texto acompanha
  if (escolhaAnterior !== escolhido?.rotulo) {
    setEscolhaAnterior(escolhido?.rotulo)
    setConsulta(escolhido?.rotulo ?? '')
  }

  const lista = useMemo(() => {
    const q = normalizar(consulta.trim())
    const base = q && q !== normalizar(escolhido?.rotulo ?? '\u0000') ? itens.filter((i) => normalizar(`${i.rotulo} ${i.sub ?? ''}`).includes(q)) : itens
    return base.slice(0, 8)
  }, [consulta, itens, escolhido?.rotulo])

  const escolher = (i: ItemBusca) => {
    aoEscolher(i.id)
    setConsulta(i.rotulo)
    setAberto(false)
  }

  return (
    <div className="relative flex flex-col gap-1 text-sm">
      <label className="font-medium text-slate-700" htmlFor={idLista + '-in'}>
        {rotulo}
      </label>
      <input
        id={idLista + '-in'}
        role="combobox"
        aria-expanded={aberto}
        aria-controls={idLista}
        aria-autocomplete="list"
        value={consulta}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setConsulta(e.target.value)
          setAtivo(0)
          setAberto(true)
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => setAberto(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAberto(true)
            setAtivo((a) => Math.min(a + 1, lista.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAtivo((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && aberto && lista[ativo]) {
            e.preventDefault()
            escolher(lista[ativo])
          } else if (e.key === 'Escape' && aberto) {
            e.stopPropagation() // fecha só a lista, não a janela
            setAberto(false)
          }
        }}
        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
      />
      {aberto && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-auto rounded border border-slate-200 bg-white shadow-lg"
        >
          {lista.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">{vazio}</li>}
          {lista.map((i, n) => (
            <li
              key={i.id}
              role="option"
              aria-selected={i.id === valorId}
              onMouseDown={(e) => {
                e.preventDefault() // não deixa o campo perder o foco antes do clique
                escolher(i)
              }}
              onMouseEnter={() => setAtivo(n)}
              className={`cursor-pointer px-3 py-1.5 ${n === ativo ? 'bg-blue-50' : ''}`}
            >
              <div className="font-medium">{i.rotulo}</div>
              {i.sub && <div className="text-xs text-slate-500">{i.sub}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
