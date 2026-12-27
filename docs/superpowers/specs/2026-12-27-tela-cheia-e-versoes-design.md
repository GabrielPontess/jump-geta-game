# Tela cheia, cenário em volta e versões

Aprovado em 27/12/2026. Sai na versão 1.4.0.

**Por quê:** no computador, o jogo ocupava 38% de uma janela de 1600x800, e o resto era um azul liso. Também não havia como saber qual versão está no ar nem o que mudou.

## O que faz

- **Tela deitada (computador, celular e tablet):** o jogo preenche a janela, de 4:3 a 21:9.
- **Tela em pé:** o jogo vai de lado a lado, entre duas linhas douradas. Em cima e embaixo, o cenário escurecido, sem uma segunda lua.
- O mesmo cenário aparece durante o carregamento e nas sobras de telas fora desses formatos.
- Botões, bandeiras e ajuda crescem junto com o jogo. No celular, ficam como eram.
- No computador, a ajuda fica sobre o chão e some durante a partida.
- No toque, a ajuda não fala de teclas.
- **Versão:** `v1.4.0` na tela de início, com link para o histórico. Vem do `package.json`.
- **Histórico:** `CHANGELOG.md`, em português, escrito para quem joga. Cada versão tem uma tag e uma release no GitHub.
- **Número:** `feat` sobe o do meio, `fix` sobe o último. `chore`, `docs` e `test` não geram versão.
- As versões 1.0.0 a 1.3.0 são marcadas nos commits que já existem, sem reescrever nenhum.

Fora do escopo: cortar os lados do jogo para preencher o celular em pé. Sobraria um terço da largura, e os obstáculos apareceriam em cima da hora.

## Caminhos

- **Tela cheia, com cenário em volta quando está em pé (escolhido):** aproveita o que o celular deitado já fazia. Em troca, no computador os obstáculos aparecem um pouco antes.
- **Só o cenário em volta:** não muda a dificuldade, mas o jogo segue pequeno no computador.
- **Moldura de fliperama ou de santuário:** mais enfeite, com o jogo do mesmo tamanho ou menor.

## Partes

1. `src/style.css`: formatos, cenário em volta e tamanhos proporcionais. Testes em `e2e/screen.spec.ts`.
2. `src/texts.ts`: ajuda para toque e texto da versão.
3. `index.html`, `src/main.ts` e `src/engine/input.ts`: o link da versão, que não pode começar a partida.
4. `CHANGELOG.md` e `package.json`. `tests/changelog.test.ts` confere que os dois dizem a mesma versão.
5. `docs/arquitetura.md`: decisões, padrão de commits e como lançar uma versão.
