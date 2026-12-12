[![MarmoCAD: desenhos técnicos para marmorarias, direto no navegador](assets/banner.svg)](https://github.com/PixieCyber/MarmoCad)

### Desenhe a peça, defina a escala e saia com o projeto pronto para a produção.

[![Status](https://img.shields.io/badge/status-em_desenvolvimento-8B5CF6?style=flat-square&labelColor=0B1020)](#jornada-em-sprints)
[![Sprint](https://img.shields.io/badge/sprint-8_de_9_conclu%C3%ADda-1E1B4B?style=flat-square&labelColor=0B1020)](#jornada-em-sprints)
[![Próximo](https://img.shields.io/badge/pr%C3%B3ximo-nuvem_na_AWS-F59E0B?style=flat-square&labelColor=0B1020)](#jornada-em-sprints)
[![Dados](https://img.shields.io/badge/dados-no_navegador-1E1B4B?style=flat-square&labelColor=0B1020)](#salvamento-e-backup)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-todos_os_direitos_reservados-1E1B4B?style=flat-square&labelColor=0B1020)](#licença)

[![](assets/divider.svg)](#sobre-o-projeto)

## Sobre o projeto

[#sobre-o-projeto](#sobre-o-projeto)

O MarmoCAD é um editor de desenhos técnicos 2D feito para quem trabalha com pedra. Ele tem a lógica de um CAD (escala, réguas em milímetros, grade, snap e cotas), mas pensado para ser simples: o marmorista desenha a bancada, o lavatório ou a soleira com medidas exatas e exporta o projeto com os dados do cliente, o número do pedido e a lista de peças.

| **🎯 Objetivo**<br>Projeto cotado e pronto<br>para o cliente e para a produção | **🧱 Stack**<br>React, TypeScript e SVG<br>com motor de desenho próprio | **☁️ Agora**<br>Dados no navegador<br>nuvem na AWS no futuro |
| :--- | :--- | :--- |

[![](assets/divider.svg)](#veja-funcionando)

## Veja funcionando

[#veja-funcionando](#veja-funcionando)

| Editor | PDF exportado |
| :---: | :---: |
| ![Editor do MarmoCAD com uma bancada em L cotada](assets/editor.png) | ![Página 1 do PDF com desenho, cotas e legenda](assets/pdf.png) |
| Bancada em L inserida do catálogo, já com cotas | Desenho em escala 1:15 com a legenda do pedido |

[![](assets/divider.svg)](#o-que-ele-faz)

## O que ele faz

[#o-que-ele-faz](#o-que-ele-faz)

| | |
| :--- | :--- |
| **Desenho livre**<br>Linha, polilinha, retângulo, círculo e arco, com o mouse e com medidas digitadas (`800`, `2000x600`, `d300`). | **Precisão de CAD**<br>Zoom, pan, grade e réguas em mm, snap (extremo, meio, centro, grade) e modo ortogonal. |
| **Edição sem medo**<br>Seleção por caixa, mover, copiar, apagar, desfazer e refazer. | **Cotas**<br>Cotas manuais e automáticas, com texto legível em qualquer escala. |
| **Peças prontas**<br>Bancada, prateleira, soleira, peitoril, bancadas em L e em U e lavatórios com 6 tipos de cuba (embutir, sobrepor, semi-encaixe, apoio, esculpida e parede) , bancada chanfrada e nicho de banheiro, com planta, vista frontal e corte, a partir das medidas. | **Escala e folha**<br>Escolha de escala (1:1 até 1:500) e moldura A4 ou A3 para ver o que cabe no papel. |
| **Projetos salvos**<br>Salvamento automático, vários projetos e backup para baixar e restaurar. | **Exportação**<br>PDF vetorial, PNG em 300 dpi e lista de peças em CSV para o plano de corte. |

[![](assets/divider.svg)](#atalhos)

## Atalhos

[#atalhos](#atalhos)

| Ferramentas | Teclas | Edição | Teclas |
| :--- | :--- | :--- | :--- |
| Selecionar | `S` | Desfazer / Refazer | `Ctrl+Z` / `Ctrl+Y` |
| Linha | `L` | Copiar / Colar / Duplicar | `Ctrl+C` / `Ctrl+V` / `Ctrl+D` |
| Polilinha | `P` | Selecionar tudo | `Ctrl+A` |
| Retângulo | `R` | Salvar agora | `Ctrl+S` |
| Círculo | `C` | Cancelar | `Esc` |
| Arco | `A` | Ortogonal (ORTO) | `F8` |
| Cota | `D` | Snap | `F3` |
| Mão (pan) | `M` ou espaço | Apagar | `Delete` |

[![](assets/divider.svg)](#salvamento-e-backup)

## Salvamento e backup

[#salvamento-e-backup](#salvamento-e-backup)

Os projetos ficam no navegador (IndexedDB), com salvamento automático. Como cada navegador guarda os seus próprios dados, o app tem backup: **Projetos → Baixar backup de todos** gera um arquivo `.json`, e **Restaurar backup** traz os projetos de volta sem apagar nada do que já existe. Arquivos danificados são recusados ou limpos antes de entrar.

[![](assets/divider.svg)](#cadastro-da-marmoraria)

## Cadastro da marmoraria

[#cadastro-da-marmoraria](#cadastro-da-marmoraria)

Em **Dados do projeto**, cliente, pedido, material e observações podem vir do cadastro de clientes e orçamentos da marmoraria. Escolher um cliente ou um orçamento preenche os campos, e todos continuam editáveis à mão. O botão **Desligar** solta o projeto do cadastro sem apagar o que já foi preenchido.

O editor não conhece o sistema: ele pede os dados a uma *fonte*, registrada uma vez na inicialização do app (`src/modules/desenhos/integracao/fonte.ts`).

```ts
definirFonte({
  rotulo: 'Cadastro da marmoraria',
  marmoraria: () => 'Marmoraria Cesar Rangel',
  listarClientes: async () => [{ id: 'c1', nome: 'Maria Souza' }],
  listarOrcamentos: async (clienteId) => [
    { id: 'o1', numero: '1042', clienteId: 'c1', material: 'Granito São Gabriel, 2 cm' },
  ],
})
```

O editor também aceita `orcamentoId` (abre ou cria o desenho daquele orçamento) e `aoEnviarPecas` (mostra o botão "Enviar ao plano de corte" na janela Exportar). Quem integra usa o componente `Editor`:

```tsx
<Editor fonte={minhaFonte} orcamentoId={id} aoVoltar={voltar} aoEnviarPecas={enviar} />
```

Sem fonte registrada, o app funciona sozinho: dá para digitar tudo ou importar um arquivo `.json` com clientes e orçamentos (o formato aparece na própria janela).

[![](assets/divider.svg)](#stack-tecnológica)

## Stack tecnológica

[#stack-tecnológica](#stack-tecnológica)

[![React](https://img.shields.io/badge/React-1E1B4B?style=flat-square&logo=react&logoColor=C4B5FD&labelColor=0B1020)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-1E1B4B?style=flat-square&logo=typescript&logoColor=C4B5FD&labelColor=0B1020)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-1E1B4B?style=flat-square&logo=vite&logoColor=C4B5FD&labelColor=0B1020)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-1E1B4B?style=flat-square&logo=tailwindcss&logoColor=C4B5FD&labelColor=0B1020)](https://tailwindcss.com)
[![Zustand](https://img.shields.io/badge/Zustand-1E1B4B?style=flat-square&labelColor=0B1020)](https://zustand.docs.pmnd.rs)
[![SVG](https://img.shields.io/badge/SVG-motor_pr%C3%B3prio-8B5CF6?style=flat-square&logo=svg&logoColor=C4B5FD&labelColor=0B1020)](#arquitetura)
[![IndexedDB](https://img.shields.io/badge/IndexedDB-1E1B4B?style=flat-square&labelColor=0B1020)](#salvamento-e-backup)
[![jsPDF](https://img.shields.io/badge/jsPDF-1E1B4B?style=flat-square&labelColor=0B1020)](https://github.com/parallax/jsPDF)
[![Vercel](https://img.shields.io/badge/Vercel-1E1B4B?style=flat-square&logo=vercel&logoColor=C4B5FD&labelColor=0B1020)](https://vercel.com)
[![AWS](https://img.shields.io/badge/AWS-planejado-F59E0B?style=flat-square&logo=amazonwebservices&logoColor=0B1020&labelColor=0B1020)](#jornada-em-sprints)

[![](assets/divider.svg)](#arquitetura)

## Arquitetura

[#arquitetura](#arquitetura)

```
src/modules/desenhos/
  types.ts            Modelo de dados (Desenho, Entidade)
  store.ts            Estado global (Zustand) e histórico
  engine/             Viewport, grade, snap, geometria, arcos, cotas, seleção
  tools/              Ferramentas de desenho
  pecas/catalogo.ts   Catálogo de peças prontas
  persistencia/       IndexedDB, autosave, backup e validação dos dados
  integracao/         Fonte do cadastro de clientes e orçamentos (definirFonte)
  exportar/           Folha, PDF, PNG, CSV e lista de peças
  components/         Canvas, barra, painéis e janelas
```

Regras do projeto:

1. O modelo guarda sempre milímetros, nunca pixels.
2. O eixo Y do CAD cresce para cima. A inversão acontece só no `viewport.ts`.
3. O motor de desenho é próprio, em SVG, sem biblioteca de canvas.
4. Todo dado que vem do banco ou de arquivo é tratado como não confiável e validado antes de entrar.
5. `clienteId` e `pedido` são campos simples, para facilitar a integração com o sistema da marmoraria.

[![](assets/divider.svg)](#jornada-em-sprints)

## Jornada em sprints

[#jornada-em-sprints](#jornada-em-sprints)

Cada sprint termina com algo funcionando.

| | Sprint | Entrega | Status |
| :-: | :--- | :--- | :-: |
| 00 | Setup | Repositório, Vite, Tailwind, Zustand e deploy | ✅ |
| 01 | Modelo e viewport | Canvas SVG com grade, zoom, pan e réguas em mm | ✅ |
| 02 | Ferramentas básicas | Linha, retângulo e círculo com snap, ORTO e medida digitada | ✅ |
| 03 | Edição | Seleção, mover, copiar, apagar, desfazer e refazer | ✅ |
| 04 | Cotas e escala | Cotas, escala, polilinha, arco e folha A4/A3 | ✅ |
| 05 | Peças prontas | Catálogo: bancada, lavatórios com 6 tipos de cuba, prateleira, soleira, peitoril, L e U | ✅ |
| 06 | Projetos salvos | IndexedDB, dados do pedido e backup | ✅ |
| 07 | Exportação | PDF com legenda, PNG e lista de peças para o plano de corte | ✅ |
| 08 | Integração | Módulo dentro do sistema da marmoraria: rota `/desenhos`, cliente e orçamento do cadastro, peças enviadas ao plano de corte | ✅ |
| 09 | Nuvem | Sincronização e autenticação na AWS | ![futuro](https://img.shields.io/badge/futuro-1E1B4B?style=flat-square&labelColor=0B1020) |

[![](assets/divider.svg)](#como-rodar)

## Como rodar

[#como-rodar](#como-rodar)

```bash
npm install
npm run dev
```

Para gerar a versão de produção: `npm run build`.

## Licença

[#licença](#licença)

Copyright © 2026 Gabrielly Santos Nunes ([@PixieCyber](https://github.com/PixieCyber)).
Todos os direitos reservados.

[![Feito por Gabrielly Santos Nunes](assets/footer.svg)](https://github.com/PixieCyber)
