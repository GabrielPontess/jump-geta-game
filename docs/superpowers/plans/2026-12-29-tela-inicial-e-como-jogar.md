# Plano: tela de início limpa e painel "Como jogar"

**Especificação:** [2026-12-29-tela-inicial-e-como-jogar-design.md](../specs/2026-12-29-tela-inicial-e-como-jogar-design.md)

**Como funciona:** o painel é um `<dialog>` com o mesmo estilo do ranking. Os textos ficam em `texts.ts`, os números vêm de `config.ts` e os desenhos saem do `Renderer`, que já conhece as folhas de sprites.

## Regras

- Nenhuma dependência nova. O `core` não muda.
- Todo texto em português e inglês. Um teste confere se nenhum obstáculo ficou sem explicação nos dois.
- Em telas de 320x568 a 2560x700, nada sai da tela nem fica em cima de outro.

## Tarefa 1: tela de início

Arquivos: `index.html`, `src/style.css`, `src/main.ts`, `src/texts.ts`, `src/render/renderer.ts`. Testes: `e2e/screen.spec.ts`, `e2e/loading.spec.ts`, `e2e/ranking.spec.ts`.

- [x] Teste: em todos os formatos, `#guide-open`, `#ranking-open`, `#languages` e `#version` cabem sem sobreposição, e os dois do meio ficam centralizados.
- [x] `index.html`: grupo `.menu` com `#guide-open`, `#share` e `#ranking-open`, e grupo `.corner` com bandeiras e versão. Sai `#help`.
- [x] Teste: no celular, tocar no meio da tela começa a partida, mesmo com os botões por perto.
- [x] `Renderer`: no início, desenha só o recorde, se houver, e as duas linhas da mensagem.

## Tarefa 2: painel

Arquivos: criar `src/engine/guide-panel.ts`, `tests/guide.test.ts` e `e2e/guide.spec.ts`. Mudar `src/texts.ts`, `src/render/renderer.ts`, `src/main.ts`, `src/style.css` e `index.html`.

- `texts.guide.sections(isTouch: boolean): readonly GuideSection[]`: títulos, linhas e o nome do desenho de cada uma (`GuideIcon`).
- `Renderer.portrait(icon: GuideIcon): HTMLCanvasElement`: um quadro parado, sem a sobra transparente.
- `new GuidePanel(elements, portrait, texts.guide)`, com `setTexts(texts.guide)`.
- [x] Testes:
  - abre sem começar a partida, fecha com o botão e com Esc, e depois o espaço joga;
  - o botão some na partida e na derrota;
  - tem todos os obstáculos, com os números do `config.ts` e um desenho visível em cada um;
  - os comandos mudam conforme o aparelho;
  - em inglês, não sobra nada em português;
  - cabe na tela em 320x568, 740x360 e 1280x720, rola só o conteúdo, e "Fechar" fica sempre à vista;
  - o teclado rola o conteúdo sem mexer no jogo.

## Tarefa 3: fechar

- [x] `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e`.
- [x] Conferir no navegador, no computador e no celular.
- [x] Versão 1.8.0, `CHANGELOG.md` e `docs/arquitetura.md`.
