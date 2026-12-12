// Passos "bonitos" da grade em mm (sequência 1-5-10-50-100...).
const PASSOS = [1, 5, 10, 50, 100, 500, 1000, 5000, 10000, 50000]

/** Escolhe o espaçamento da grade menor e da maior conforme o zoom. */
export function passosDaGrade(zoom: number): { menor: number; maior: number } {
  let i = PASSOS.findIndex((p) => p * zoom >= 10)
  if (i === -1) i = PASSOS.length - 2
  return { menor: PASSOS[i], maior: PASSOS[Math.min(i + 1, PASSOS.length - 1)] }
}

/** Todos os múltiplos de `passo` entre min e max. */
export function multiplos(min: number, max: number, passo: number): number[] {
  const out: number[] = []
  const ini = Math.ceil(min / passo)
  const fim = Math.floor(max / passo)
  for (let k = ini; k <= fim && out.length < 3000; k++) out.push(k * passo)
  return out
}

/** Espaçamento dos números nas réguas: o menor passo que deixa os rótulos a pelo menos 60 px. */
export function passoRotulo(zoom: number): number {
  return PASSOS.find((p) => p * zoom >= 60) ?? PASSOS[PASSOS.length - 1]
}
