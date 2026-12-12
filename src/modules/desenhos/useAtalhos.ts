import { useEffect } from 'react'
import { useDesenhoStore } from './store'

/** Atalhos de teclado do editor. */
export function useAtalhos() {
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const s = useDesenhoStore.getState()

      if (e.key === 'Escape') return s.cancelar()
      if (e.key === 'Enter') {
        e.preventDefault()
        return s.confirmarMedida()
      }
      if (e.key === 'F8') {
        e.preventDefault()
        return s.alternarOrtogonal()
      }
      if (e.key === 'F3') {
        e.preventDefault()
        return s.alternarSnap()
      }

      // Enquanto desenha, as teclas digitam a medida
      if (s.inicio) {
        if (e.key === 'Backspace') {
          e.preventDefault()
          return s.apagarChar()
        }
        if (/^[0-9.,xXdD;-]$/.test(e.key)) {
          e.preventDefault()
          return s.digitar(e.key.toLowerCase())
        }
        return
      }

      // Sem nada em andamento, as letras escolhem a ferramenta
      const k = e.key.toLowerCase()
      if (k === 'l') s.selecionarFerramenta('linha')
      else if (k === 'r') s.selecionarFerramenta('retangulo')
      else if (k === 'c') s.selecionarFerramenta('circulo')
      else if (k === 'm') s.selecionarFerramenta('mao')
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])
}
