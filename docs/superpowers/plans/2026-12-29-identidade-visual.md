# Plano: identidade visual

**Especificação:** [2026-12-29-identidade-visual-design.md](../specs/2026-12-29-identidade-visual-design.md)

**Como funciona:** a arte fica em `src/ui` e entra embutida no CSS. A classe `.board` desenha a moldura, e `.button` os botões. Pausa e fim de jogo deixam de ser texto no canvas e viram HTML, em `src/engine/match-panels.ts`.

## Regras

- Nenhuma dependência nova. O `core` continua sem conhecer o navegador.
- `--p` é um pixel da arte na interface: `max(1.25px, var(--height) / 300)`. O texto tem 8 deles.

## Tarefa 1: arte

Arquivos: `src/ui/*.png`, `vite.config.ts`.

- [x] Moldura, três botões, botão do início, faixa do recorde, plaquinha, medalhas, emblema e ícones de som.
- [x] Build sem pedido novo de imagem durante a partida.

## Tarefa 2: sair da partida

Arquivos: `src/core/game.ts`. Testes: `tests/game.test.ts`.

- [x] `restart(): GameEvent[]`: da pausa, começa outra partida limpa. Nas outras fases, não faz nada. Na derrota, quem recomeça é o `press`.
- [x] `quit(): void`: da pausa, volta para `ready` com a cena limpa e o recorde mantido.

## Tarefa 3: moldura e botões

Arquivos: `src/style.css`, `index.html`, `src/engine/ranking-panel.ts`, `src/engine/guide-panel.ts`.

- [x] Ranking e "Como jogar" na moldura, com medalhas e só o conteúdo rolando.

## Tarefa 4: pausa e fim de jogo

Arquivos: `src/engine/match-panels.ts` (novo), `src/main.ts`, `src/engine/input.ts`, `src/render/renderer.ts`, `src/texts.ts`. Testes: `e2e/panels.spec.ts` (novo).

- [x] Continuar, Reiniciar e Menu. O clique que devolve o foco à janela não reinicia.
- [x] Nenhum botão recebe o foco sozinho: o espaço apertado na queda não pode acionar um deles.
- [x] O fim de jogo mostra pontos, recorde e gemas, e tudo cabe de 320x568 a 1280x720.

## Tarefa 5: início

Arquivos: `index.html`, `src/style.css`, `src/main.ts`, `src/render/renderer.ts`.

- [x] Plaquinhas de recorde e som, sem cobrir a logo em nenhum formato.

## Tarefa 6: fechar

- [x] `npm run lint`, `npm run typecheck`, `npm test` e os testes de navegador das telas.
- [x] Conferir no navegador, no computador e no celular.
- [x] Versão 2.0.0, `CHANGELOG.md` e `docs/arquitetura.md`.
