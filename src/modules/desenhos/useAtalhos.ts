import { useEffect } from 'react'
import { useDesenhoStore } from './store'
import { salvarAgora } from './persistencia/autosave'
import { FERRAMENTAS } from './tools/ferramentas'

/** Atalhos de teclado do editor. */
export function useAtalhos() {
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      // Ctrl+S sempre salva (e impede o navegador de "salvar a página")
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void salvarAgora()
        return
      }

      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable)) return

      const s = useDesenhoStore.getState()
      if (s.modal) return // janela aberta: o editor não reage ao teclado

      // Ctrl (ou Cmd): desfazer, refazer, copiar, colar, duplicar, selecionar tudo
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'z') {
          e.preventDefault()
          return e.shiftKey ? s.refazer() : s.desfazer()
        }
        if (k === 'y') {
          e.preventDefault()
          return s.refazer()
        }
        if (k === 'c') return s.copiar()
        if (k === 'v') return s.colar()
        if (k === 'd') {
          e.preventDefault()
          return s.duplicar()
        }
        if (k === 'a') {
          e.preventDefault()
          return s.selecionarTudo()
        }
        return
      }
      if (e.altKey) return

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

      const digita = s.inicio || FERRAMENTAS[s.ferramenta].digita
      // Enquanto desenha, as teclas digitam a medida
      if (digita) {
        if (e.key === 'Backspace') {
          e.preventDefault()
          return s.apagarChar()
        }
        if ((e.key === 'c' || e.key === 'C') && s.ferramenta === 'polilinha') {
          e.preventDefault()
          return s.fecharPolilinha()
        }
        if (/^[0-9.,xXdD;-]$/.test(e.key) && (s.inicio || /^[0-9.,]$/.test(e.key))) {
          e.preventDefault()
          return s.digitar(e.key.toLowerCase())
        }
        if (s.inicio) return
      }

      // Com objetos selecionados: Delete apaga e as setas movem (Shift = passo maior)
      if (s.selecao.length > 0) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault()
          return s.apagarSelecao()
        }
        const passo = e.shiftKey ? 100 : 10
        if (e.key === 'ArrowLeft') return e.preventDefault(), s.moverSelecao(-passo, 0)
        if (e.key === 'ArrowRight') return e.preventDefault(), s.moverSelecao(passo, 0)
        if (e.key === 'ArrowUp') return e.preventDefault(), s.moverSelecao(0, passo)
        if (e.key === 'ArrowDown') return e.preventDefault(), s.moverSelecao(0, -passo)
      }

      // Sem nada em andamento, as letras escolhem a ferramenta
      const k = e.key.toLowerCase()
      if (k === 's') s.selecionarFerramenta('selecionar')
      else if (k === 'l') s.selecionarFerramenta('linha')
      else if (k === 'p') s.selecionarFerramenta('polilinha')
      else if (k === 'r') s.selecionarFerramenta('retangulo')
      else if (k === 'c') s.selecionarFerramenta('circulo')
      else if (k === 'a') s.selecionarFerramenta('arco')
      else if (k === 'd') s.selecionarFerramenta('cota')
      else if (k === 'm') s.selecionarFerramenta('mao')
      else if (k === 'x') s.selecionarFerramenta('texto')
      else if (k === 'b') s.selecionarFerramenta('mover')
      else if (k === 'g') s.selecionarFerramenta('girar')
      else if (k === 'e') s.selecionarFerramenta('espelhar')
      else if (k === 'o') s.selecionarFerramenta('deslocar')
      else if (k === 't') s.selecionarFerramenta('aparar')
      else if (k === 'f') s.selecionarFerramenta('arredondar')
      else if (k === 'j') s.juntarLinhas()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])
}
