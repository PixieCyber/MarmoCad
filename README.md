# MarmoCAD

Editor de desenhos técnicos 2D para marmorarias, direto no navegador. Estilo CAD: escala, réguas, grade, snap e cotas. Pensado para ser fácil e intuitivo, e para virar um módulo do MarmorePro.

> Status: em desenvolvimento (Sprint 7 concluída)

## Objetivo

Permitir que o marmorista desenhe qualquer peça de pedra (bancadas, lavatórios, prateleiras, soleiras, peças em L ou U, recortes) com medidas exatas, e gere o projeto pronto para produção: desenho cotado, dados do cliente e do pedido, e lista de materiais.

## Funcionalidades previstas

- Desenho livre com mouse: linha, polilinha, retângulo, círculo e arco
- Medidas exatas digitadas durante o desenho
- Zoom, pan, grade e réguas em milímetros
- Snap (pontos finais, meio, centro, grade) e modo ortogonal
- Seleção, mover, copiar, apagar, desfazer e refazer
- Cotas (dimensões) automáticas
- Peças prontas: bancada, lavatório com cuba, prateleira, bancada em L
- Salvamento no navegador com backup (baixar e restaurar)
- Exportação em PDF com escala, PNG e lista de peças para plano de corte
- Legenda no PDF: marmoraria, cliente, número do pedido, lista de materiais e desenho

## Stack

- React + TypeScript + Vite
- Tailwind CSS
- Zustand (estado e histórico)
- SVG com motor de desenho próprio
- IndexedDB (dados no navegador, por enquanto)
- jsPDF + svg2pdf (exportação em PDF)
- Deploy: Vercel. Futuro: sincronização na AWS (DynamoDB)

## Arquitetura

```
src/modules/desenhos/
  types.ts          Modelo de dados (Desenho, Entidade)
  engine/
    viewport.ts     Conversão mm <-> tela, zoom e pan
    snap.ts         Pontos de imãs
    geometry.ts     Funções geométricas puras
  tools/            Uma ferramenta por arquivo
  pecas/catalogo.ts Catálogo de peças prontas (bancada, lavatório, L, U...)
  store.ts          Estado global e histórico
  components/       Canvas, barra de ferramentas, painéis
```

Regras do projeto:

1. O modelo guarda sempre milímetros, nunca pixels.
2. O eixo Y do CAD cresce para cima. A inversão acontece só no `viewport.ts`.
3. Cada ferramenta é independente e tem `onPointerDown`, `onPointerMove` e `onPointerUp`.
4. `clienteId` e `pedido` são campos simples, para facilitar a integração com o MarmorePro.

## Roadmap em sprints

Cada sprint termina com algo funcionando e publicado na Vercel.

### Sprint 0: Setup
- [x] Repositório público no GitHub
- [x] Projeto Vite (React + TS), Tailwind e Zustand
- [ ] Deploy na Vercel
- [x] README publicado

Entrega: site no ar com tela inicial.

### Sprint 1: Modelo e viewport
- [x] `types.ts` com `Desenho` e `Entidade`
- [x] `viewport.ts` (mundo <-> tela, zoom, pan)
- [x] Canvas SVG com grade
- [x] Réguas horizontal e vertical em mm

Entrega: área de desenho com zoom, pan, grade e réguas.

### Sprint 2: Ferramentas básicas
- [x] Linha, retângulo e círculo
- [x] Snap na grade e nos pontos das entidades
- [x] Modo ortogonal
- [x] Digitar a medida exata ao desenhar

Entrega: é possível desenhar uma peça simples com medidas exatas.

### Sprint 3: Edição
- [x] Selecionar (clique e caixa)
- [x] Mover, copiar e apagar
- [x] Desfazer e refazer
- [x] Painel de propriedades da entidade

Entrega: desenhos podem ser corrigidos sem refazer.

### Sprint 4: Cotas e escala
- [x] Cotas lineares
- [x] Escolha de escala (1:1, 1:5, 1:10, 1:20, 1:50)
- [x] Polilinha e arco
- [x] Cotas automáticas (linha, retângulo, polilinha e círculo)
- [x] Moldura da folha (A4/A3) na escala escolhida
- [x] Área e perímetro no painel de propriedades

Entrega: desenho cotado e com escala.

### Sprint 5: Peças prontas
- [x] Bancada retangular
- [x] Lavatório com cuba e recortes
- [x] Prateleira, soleira e peitoril
- [x] Bancada em L e em U

- [x] Catálogo com miniatura, medidas editáveis e opção de inserir com cotas
- [x] Peças agrupadas ("Selecionar peça inteira"), base para a lista de peças da Sprint 7

Entrega: peças geradas em segundos a partir das medidas.

### Sprint 6: Projetos salvos
- [x] Salvar e abrir desenhos no IndexedDB (salvamento automático, Ctrl+S)
- [x] Dados do projeto: marmoraria, cliente, número do pedido, material e observações
- [x] Backup: baixar e restaurar (nunca sobrescreve; arquivos danificados são ignorados)

Entrega: projetos não se perdem ao fechar o navegador.

### Sprint 7: Exportação
- [x] PDF vetorial com escala, desenho, legenda (marmoraria, cliente, pedido, material) e lista de materiais (página 2)
- [x] PNG em 300 dpi
- [x] Lista de peças para o plano de corte (CSV; peças iguais agrupadas, recortes descontados da área)

Entrega: projeto pronto para enviar ao cliente e para a produção.

### Sprint 8: Integração com o MarmorePro
- [ ] Copiar o módulo para o MarmorePro e criar a rota `/desenhos`
- [ ] Cliente e pedido vindos do cadastro do MarmorePro
- [ ] Lista de peças enviada ao MarmoCut

Entrega: módulo de desenhos dentro do sistema.

### Sprint 9: Nuvem (futuro)
- [ ] Sincronização com AWS (DynamoDB)
- [ ] Autenticação

## Como rodar

```bash
npm install
npm run dev
```

## Licença

Copyright © 2026 Gabrielly Santos Nunes ([@PixieCyber](https://github.com/PixieCyber)).
Todos os direitos reservados.
