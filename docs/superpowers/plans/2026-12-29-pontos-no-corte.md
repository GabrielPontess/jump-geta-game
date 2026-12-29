# Plano: pontos no corte

**Especificação:** [2026-12-29-pontos-no-corte-design.md](../specs/2026-12-29-pontos-no-corte-design.md)

**Como funciona:** cada obstáculo tem `cutPoints` no `config.ts`. Todo ponto ganho por corte ou gema passa por um lugar só no `Game`, que soma ao placar e guarda um `Gain` para o `Renderer` desenhar.

## Regras

- Nenhuma dependência nova. O `core` continua sem conhecer o navegador.
- Os testes de sobrevivência continuam exigindo zero cortes.

## Tarefa 1: pontos

Arquivos: `src/config.ts`, `src/core/gains.ts` (novo), `src/core/game.ts`. Testes: `tests/game.test.ts`, `tests/gains.test.ts` (novo).

- `CUT_POINTS = { obstacle: 20, enemy: 50 }` e `OBSTACLES[kind].cutPoints`. A flecha vale 0.
- `GAIN = { duration, rise, spacing }`: tempo na tela, velocidade da subida e distância mínima entre dois valores.
- `interface Gain { points; x; altitude; elapsed }`, `addGain(gains, gain)` e `ageGains(gains, dt)`.
- `Game.gains: readonly Gain[]`.
- [x] Testes:
  - cada obstáculo cortado soma o valor dele;
  - flecha e arqueira somam 50, com um `Gain` só;
  - o corte pode bater o recorde;
  - bater sem carga não soma;
  - gema roxa e dourada também criam `Gain`;
  - valores próximos nascem com a distância mínima e somem no tempo certo, inclusive na derrota;
  - recomeçar limpa tudo.

## Tarefa 2: tela

Arquivos: `src/render/renderer.ts`. Conferência no navegador.

- [x] `drawGains`: texto por cima da cena, antes da mensagem. Não entra na imagem do resultado.

## Tarefa 3: textos e versão

Arquivos: `src/texts.ts`, `tests/guide.test.ts`, `docs/arquitetura.md`, `docs/whitepaper.md`, `README.md`, `CHANGELOG.md`, `package.json`.

- [x] Teste: o "Como jogar" mostra os dois valores do corte nos dois idiomas.
- [x] Versão 1.9.0.

## Tarefa 4: fechar

- [x] `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e`.
- [x] Conferir no navegador, no computador e no celular.
- [ ] Publicar o limite novo do ranking antes do jogo.
