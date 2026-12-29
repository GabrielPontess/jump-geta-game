# Tela de início limpa e painel "Como jogar"

Aprovado por Gabriel em 29/12/2026.

**Por quê:** a tela de início estava poluída, com os comandos escritos duas vezes, e mesmo assim só explicava o pulo duplo e a katana. Quem chega precisa bater o olho e jogar. Quem quer entender o jogo abre a explicação.

## Tela de início

- **Fica:** título, como começar, recorde (só para quem já tem um), "Como jogar", "Ranking", som, tela cheia, bandeiras e versão.
- **Sai:** pontos zerados, katana do placar, as duas linhas de regra, a palavra "Idioma" e a ajuda do rodapé, em todas as fases.
- **Lugar:** os dois botões ficam no meio, embaixo de como começar. As bandeiras diminuem e vão para o canto de baixo, ao lado da versão.
- Durante a partida e na derrota, nada muda.

## Painel "Como jogar"

Abre por cima do jogo, com rolagem, em português e inglês, com os desenhos do próprio jogo:

1. **Comandos**, conforme o aparelho.
2. **Katana:** corta uma batida, recarrega em 10 s e não dá pontos.
3. **Pontos:** tempo e gemas.
4. **Obstáculos:** quando aparecem e como passar.
5. **Inimigos:** o marco de pontos de cada um e como passar.

Os números vêm de `src/config.ts`, para o texto não ficar diferente do jogo. Todos os inimigos aparecem desde o início, mesmo os que a pessoa ainda não encontrou.

Fora do escopo: abrir o painel na pausa ou na derrota, e tutorial jogável.

## Caminhos

- **Painel em HTML, como o do ranking (escolhido):** rola, funciona com teclado e leitor de tela, e reaproveita o estilo.
- **Desenhado no canvas:** não rola nem aparece para o leitor de tela.
- **Outra página:** sai do jogo e carrega tudo de novo na volta.

## Convivência

O botão de instalar, em outra branch, também entra nesta tela. Os botões do meio ficam em um grupo, e o terceiro cabe na mesma linha em telas a partir de 360 px. Eles não podem subir para perto do meio da tela: o navegador do celular puxa para o botão um toque perto dele, e a partida não começa.
