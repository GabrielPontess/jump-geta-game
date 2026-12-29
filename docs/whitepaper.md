# Jump Geta: conceito

Um jogo de corrida com uma katana que protege. Ceci corre sem parar, a pessoa só pula, e a katana corta sozinha a batida que encerraria a partida. Depois, ela precisa recarregar.

**Situação:** a katana automática funciona no jogo, e cada corte dá pontos.

## Por que fazer

- **Ser autoral.** O Jump Tails usa Tails, personagem da Sega. O jogo novo terá personagem, arte e som próprios ou com licença clara.
- **Ter uma ideia só dele.** No Jump Tails, qualquer erro encerra a partida. Aqui, a katana perdoa um erro de tempos em tempos, e a recarga vira parte da tensão.
- **Mostrar evolução no portfólio.** O projeto parte de uma base já testada e concentra o trabalho no que é novo: mecânica, sensação de impacto e identidade.

## A experiência

Uma partida é curta e recomeça rápido. No início, há tempo para olhar cada obstáculo. Com a velocidade subindo, a pessoa joga entre duas situações: com a katana carregada, dá para arriscar; sem ela, um erro encerra a partida.

Três princípios guiam as decisões:

1. **Um comando só.** Funciona igual no teclado e no toque.
2. **A carga está sempre à vista.** O ícone no placar mostra quanto falta.
3. **O corte precisa ser gostoso.** Se cortar não divertir com retângulos, a arte não vai resolver.

## Como se joga

O único comando é pular: espaço, seta para cima, clique ou toque. De novo no ar, pulo duplo.

### Corte

- A partida começa com a katana carregada.
- Ela corta sozinha, e só na batida que encerraria a partida. Passar perto não gasta.
- Corta qualquer obstáculo inteiro, no chão ou no ar. Cada caso tem a sua animação.
- Leva 10 s para recarregar, o tempo de uns 6 obstáculos passarem. Nesse tempo, bater encerra a partida.
- O pulo continua valendo durante o golpe.
- Cortar dá pontos: 20 por obstáculo parado e 50 por bicho ou inimigo. Quem bate de propósito fica 10 s sem proteção.

### Impacto

No acerto, o jogo congela por um instante, o obstáculo se parte em dois e toca um som seco. O ícone da katana esvazia e, quando enche de novo, pisca e toca duas notas.

### Valores iniciais

Ficam em `src/config.ts`, a ajustar jogando:

| Valor                  | Início |
| ---------------------- | ------ |
| Recarga                | 10 s   |
| Congelamento no acerto | 0,06 s |
| Duração do golpe       | 0,3 s  |

## Personagem e mundo

Ceci é uma personagem original, de jaqueta, vestido e geta, e carrega uma katana.

Requisitos para a arte, qualquer que seja o estilo:

- A silhueta e a katana são reconhecíveis em tamanho de celular.
- Correr, pular, cortar no chão, cortar no ar e perder têm animações próprias.
- Os obstáculos se distinguem pela forma, não só pela cor.

Um cenário japonês combina com a katana, mas o tema está em aberto. As regras não dependem dele.

## Tecnologia

A stack continua a mesma: TypeScript, Vite e Canvas 2D, com Vitest, Playwright e publicação no GitHub Pages. O jogo tem um cenário, colisão simples e poucos elementos na tela, então um framework como Phaser não se paga agora. Ele volta à conversa se surgirem fases desenhadas, física ou muitos inimigos.

O projeto fica em repositório próprio.

| Parte                                                            | Origem     |
| ---------------------------------------------------------------- | ---------- |
| Loop, pulo, obstáculos, gemas, recorde, tela cheia, compartilhar | Jump Tails |
| Katana, animações de Ceci, falas e sons                          | Novo       |
| Trilha                                                           | Pixabay    |

Seguem valendo as decisões da [arquitetura do Jump Tails](arquitetura.md): regras separadas do navegador, passo fixo e sorteio controlado, para testar partidas inteiras sem abrir a tela.

## Caminho até o lançamento

1. **Base.** O Jump Tails com Ceci. Feito.
2. **Katana.** Corte automático com recarga. Feito, falta ajustar jogando.
3. **Primeira versão.** Tema, obstáculos, sons e trilha próprios.
4. **Depois do lançamento.** Uma novidade por vez: inimigos, golpes novos, chefe, fases do cenário, medalhas e desafio do dia. O ranking fica por último, porque precisa de servidor.

### O que decide se a katana fica como está

Depois de umas dez partidas, três respostas precisam ser "sim":

1. O corte é gostoso de ver?
2. Dá para entender que ele aconteceu e que a katana descarregou?
3. A recarga muda o jeito de jogar?

## Riscos

| Risco                                          | Resposta                                                  |
| ---------------------------------------------- | --------------------------------------------------------- |
| O corte deixar o jogo fácil demais             | Aumentar a recarga                                        |
| O corte passar despercebido em alta velocidade | Congelamento maior, som mais forte ou ícone perto de Ceci |
| Os obstáculos ficarem rápidos demais           | Limitar a velocidade e a distância mínima entre eles      |
| Parecer um Jump Tails com outra roupa          | Obstáculos, cenário e som próprios antes de publicar      |

## Em aberto

- História e tema.
- Quem faz a arte e a trilha, e com qual licença.

## Precisa de prova

- Se o corte automático diverte e fica claro em alta velocidade.
- Se os valores iniciais fazem sentido, e se 20 e 50 pontos bastam para alguém arriscar o corte.
- Se já existe jogo parecido. Não houve pesquisa de mercado.
