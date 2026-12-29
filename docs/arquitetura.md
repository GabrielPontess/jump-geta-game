# Como o Jump Geta funciona

## Pastas

```
src/
  core/     regras: pulo, katana, obstáculos, gemas, colisão, dificuldade e placar
  engine/   navegador: loop, comandos, áudio, imagens, carregamento, compartilhamento, armazenamento, instalação e ranking
  render/   desenho no canvas
  config.ts todos os números do jogo
  texts.ts  todos os textos da tela, em português e inglês
  main.ts   liga as partes
```

O `core` não conhece o navegador. Ele recebe comandos e tempo, e devolve eventos como `jumped` e `died`. O `main.ts` reage aos eventos com som e texto. O ESLint barra o uso de DOM dentro do `core`.

## Decisões

- **Passo fixo de 1/60 s.** O jogo roda igual em telas de 60 e 144 Hz.
- **Desenho entre dois passos.** Cada quadro recua as posições conforme o tempo que falta para o próximo passo. Sem isso, a 144 Hz, mais da metade dos quadros repetia a imagem anterior.
- **Pulo definido por altura e duração.** Gravidade e impulso são calculados, então dá para ajustar o pulo sem tentativa e erro.
- **Distância mínima proporcional à velocidade.** Sempre há tempo de pousar e pular de novo. Um jogador automático sobrevive 2 minutos nos testes para conferir isso.
- **Pulo guardado.** Apertar até 0,1 s antes de pousar conta: Ceci pula assim que toca o chão.
- **Volta da pausa com contagem.** São 3 s com tudo parado, para a pessoa se localizar.
- **Obstáculos altos entram aos poucos.** A pilha de 2 caixas aparece aos 15 s e a de 3 aos 30 s. A de 3 só passa com o pulo duplo, e um teste tenta todos os pulos simples para garantir.
- **Nem tudo pede pulo.** A águia entra aos 20 s e passa por cima de quem fica no chão. Os testes conferem que nenhum pulo simples passa por cima dela.
- **Inimigos por marcos de pontos.** O fantasma entra aos 1500, e depois vem um a cada 1000. Ao bater o marco, o inimigo novo é o próximo sorteado, para a estreia ser notada.
- **Inimigo novo não tira gema.** No sorteio, ele divide a vez com os outros inimigos e as pilhas. Caixas e espinhos, os únicos com gemas, mantêm a chance, e a pontuação segue comparável no ranking.
- **Cada inimigo tem um jeito.** Golpe, salto e flecha dependem só da distância até Ceci, não do relógio. Assim, a lâmina aparece no mesmo instante em que a área de colisão cresce. Os testes conferem que nenhum pede mais precisão que a pilha de 2.
- **A flecha faz parte da arqueira.** Um pulo só passa pelos dois. Se a katana corta a flecha, ela cai junto: chegaria logo depois, sem tempo para outro pulo.
- **Teste de marco.** No computador de quem desenvolve, `?pontos=2500` começa a partida com esses pontos. Ela não vale recorde nem ranking, e o atalho não existe no jogo publicado.
- **Gemas são opcionais.** Cada segundo vale 10 pontos, a gema roxa vale 5 e a dourada, 25. Todo obstáculo com gema passa com o pulo simples. Os testes conferem que a dourada exige o duplo e que dá para buscá-la e continuar vivo.
- **Katana automática.** Carregada, ela transforma a batida em corte. Recarrega em 10 s e só gasta em colisão de verdade. Os testes de sobrevivência exigem zero cortes, para a katana não esconder um obstáculo impossível.
- **Cortar dá pontos.** Caixa, pilhas e espinhos valem 20, e bichos e inimigos, 50. Bater de propósito troca 10 s de proteção por pontos, sem precisar de outro comando.
- **Pontos que sobem.** Todo ganho de corte ou gema passa por um lugar só, que soma ao placar e mostra o valor na tela. Se houver outro valor perto, o novo nasce abaixo: o trio de gemas vem em 0,24 s.
- **Parada no corte.** O mundo para por 0,06 s, mas o pulo apertado nesse instante vale.
- **Duas corridas.** Ceci troca de estilo sempre que volta a correr depois de um pulo ou de um corte.
- **Uma fala por vez.** Ceci não interrompe a si mesma, só o início e a derrota cortam a fala anterior. Os sons de pulo dão lugar a qualquer fala. A mesma fala não sai duas vezes seguidas no mesmo evento.
- **Música de derrota gerada por código.** A trilha para, Ceci cai e reclama, e a música entra quando ela termina de falar. A partitura fica em `src/engine/jingle.ts`. Recomeçar interrompe na hora.
- **Sorteio por parâmetro.** Os testes repetem sempre a mesma partida.
- **Cena em 400x300, ampliada de uma vez.** Cada pixel da arte tem o mesmo tamanho na tela. O texto é desenhado depois, na resolução real.
- **Céu parado e largo.** Ele cobre a tela mais larga sem repetir, para existir uma lua só. Ruínas, cemitério e chão andam em velocidades diferentes, e a névoa clara já vem pintada nas camadas, para Ceci aparecer bem.
- **Texto maior em tela estreita.** Ele cresce até 1,6 vez em relação à cena para continuar legível no celular.
- **Tela mais larga mostra mais cenário.** No computador e no celular deitado, o jogo preenche a janela, de 4:3 a 21:9, sem esticar a arte. Os obstáculos nascem sempre além da tela mais larga, então a partida é igual em qualquer formato: só muda o quanto se vê antes.
- **Cenário em volta quando falta largura.** Com a tela em pé, o jogo vai de lado a lado, e o CSS repete o cenário, escurecido, em cima e embaixo. Preencher a tela cortaria os lados, e os obstáculos apareceriam em cima da hora.
- **Botões do tamanho do jogo.** As medidas usam `--unit`, um pixel do jogo em 800x600. Ele cresce com a tela e nunca fica menor que 1 px.
- **Tela cheia só onde o navegador deixa.** O iPhone não a oferece para páginas. Lá, basta deitar o aparelho.
- **Tudo carregado antes de jogar.** Os sprites, os sons e a trilha são baixados e preparados na tela de carregamento, com até 3 tentativas por arquivo. Sem um sprite não há jogo. Sem um som, a pessoa escolhe. Depois de 15 s, dá para jogar sem esperar a trilha, que é quase 90% do download. Com o som desligado, ela só baixa ao religar.
- **Arte e dicas no carregamento.** A ilustração cobre a tela inteira, com 121 KB, e é pedida antes de todo o resto. As dicas começam em uma sorteada, trocam a cada 6 s e leem os números do `config.ts`. Os botões de erro usam o lugar da dica, para a tela não pular.
- **Logo com os pixels da cena.** Ela tem 155x134 e é ampliada junto com o jogo. Quem converte o original é o [pixel-cat](https://github.com/pyros-projects/pixel-cat), com a receita `assets-source/arte/logo.json`: `pixel-cat run assets-source/arte/logo.json`. O carregamento usa uma cópia 4 vezes maior, que o navegador reduz sem deformar os pixels. Lá, ela é pequena e fica no canto com a tela deitada, para a ilustração aparecer.
- **O som abre antes da partida.** Abrir a saída de som trava a página por uns 0,3 s e só pode ser feito em um gesto. Por isso, a primeira partida começa logo depois disso, e no toque, ao soltar o dedo. A trava fica na tela inicial, e não no meio do jogo.
- **Moldura em peças.** Painéis e botões usam `border-image`: as pontas mantêm o desenho, e o meio estica. Uma arte só serve para qualquer tela e idioma. As peças ficam em `src/ui`, já recortadas, e entram dentro do CSS, para estarem prontas na primeira pausa. Para mudar uma, edite o PNG e confira as fatias no `style.css`.
- **Pausa e fim de jogo não são `dialog`.** Eles ficam por cima da cena sem prender o teclado: espaço e toque fora dos botões continuam a partida ou começam outra. "Reiniciar" e "Menu" ignoram o clique que só trouxe a janela de volta, porque trocar de janela pausa o jogo.
- **Imagem do resultado feita no navegador.** Um Worker gera o PNG a partir da batida, para a queda de Ceci não travar. O botão só aparece com a imagem pronta, porque o Safari pode barrar o menu de compartilhar se ele demorar a abrir. No computador, ou sem esse menu, a imagem é baixada.
- **Prévia do link com endereço completo.** Quem monta a prévia não entende endereço relativo, então o do jogo se repete no `index.html`. Um teste confere se ele é o mesmo do `config.ts` e se a capa existe.
- **Tela de início só com o essencial.** Como começar, "Como jogar", ranking, som, idioma e versão. As regras ficam no painel "Como jogar", para quem quiser ler.
- **"Como jogar" com os números do jogo.** Os textos leem o `config.ts`, e um teste confere se todo obstáculo tem explicação nos dois idiomas. Os desenhos saem das mesmas folhas de sprites da partida.
- **Instalável, com `vite-plugin-pwa`.** O plugin gera o manifesto e a lista do que fica guardado no aparelho. Depois da primeira visita, o jogo inteiro abre sem internet.
- **Guardar vem depois de carregar.** Assim, a trilha e as falas saem do cache do navegador e não baixam duas vezes. Isso só vale para arquivo que muda de nome com o conteúdo, e por isso a trilha fica em `src/music`. O jogo a guarda mesmo de quem está com o som desligado.
- **Um ícone para cada lugar.** Todos saem de `assets-source/arte/icone.jpg`. A aba mostra só o rosto, porque a cena inteira não se lê em 16 px. O do Android tem folga em volta, para o recorte redondo não cortar a gema nem a katana.
- **Versão nova só com um toque.** Recarregar no meio da partida perderia os pontos. O botão aparece no início e no fim de jogo, e espera a partida chegar ao ranking. Quem não toca recebe a versão ao fechar o jogo.
- **Versões convivem por alguns dias.** Quem não atualizou ainda joga com os pontos antigos. Se eles passarem a valer mais, a API sai antes do jogo. Se passarem a valer menos, ela precisa saber a versão do jogo, o que ainda não existe.
- **No iPhone, o app começa do zero.** Ele não divide dados com o Safari, então o nick e o recorde ficam no navegador. As instruções de instalar avisam.
- **Ranking em uma API à parte.** Ela fica em um repositório privado e confere cada resultado antes de guardar. O jogo não espera por ela: fora do ar, a partida segue, e o botão avisa o que houve com os pontos.
- **Nick sem cadastro.** O navegador guarda uma chave que prova de quem é o nick. Quem limpa os dados do site ou troca de aparelho escolhe outro.
- **Nick pedido na derrota.** O painel abre sozinho para quem não tem nick, no instante em que daria para recomeçar. Antes disso, quem aperta o espaço rápido passaria pelo pedido sem ver. Fechar libera a próxima partida, e a derrota seguinte pede de novo. No celular, o teclado espera o toque no campo, para não cobrir o painel.
- **Partida guardada.** Se o envio falhar, o jogo tenta de novo na derrota seguinte e ao abrir o painel, enquanto a página estiver aberta. Cada partida vale por 10 h, com as pausas.

## Comandos

| Comando             | O que faz                                         |
| ------------------- | ------------------------------------------------- |
| `npm test`          | Testes das regras do jogo                         |
| `npm run test:e2e`  | Joga o build no navegador, desktop e celular      |
| `npm run lint`      | ESLint e Prettier                                 |
| `npm run typecheck` | Checagem de tipos                                 |
| `npm run build`     | Gera a versão final em `dist/`                    |
| `npm run sprites`   | Refaz os spritesheets a partir de `assets-source` |
| `npm run flags`     | Redesenha as bandeiras da escolha de idioma       |
| `npm run art`       | Refaz a arte do carregamento, a capa e os ícones  |
| `npm run voices`    | Gera com a ElevenLabs as falas que faltam         |

As falas ficam em `src/voices/pt` e `src/voices/en`. A pessoa escolhe o idioma da voz e da tela nas bandeiras do início, e o padrão é português. O jogo baixa as falas dos dois, então a troca vale na hora. Os textos das falas ficam em `scripts/build-voices.mjs`. Para refazer uma, `npm run voices -- pt/slashed-2`. O script lê `ELEVENLABS_API_KEY` do `.env`, que não vai para o repositório nem para o jogo.

Para os testes de navegador, rode antes `npx playwright install chromium`. Eles usam uma API do ranking de mentira e rodam sem o service worker, que responderia no lugar da rede. Só `e2e/pwa.spec.ts` o liga.

Em desenvolvimento, o jogo procura a API do ranking em `http://localhost:8787`. Sem ela, só o ranking fica fora do ar.

## Commits e versões

Os commits usam prefixo, com o texto em português: `feat: põe a música de derrota`.

| Prefixo                             | Quando usar                          | Versão         |
| ----------------------------------- | ------------------------------------ | -------------- |
| `feat`                              | Algo novo para quem joga             | Sobe o do meio |
| `fix`                               | Correção                             | Sobe o último  |
| `docs`, `test`, `chore`, `refactor` | O jogo continua igual para quem joga | Não muda       |

Para lançar uma versão:

1. `npm version minor --no-git-tag-version`, ou `patch` se só houver correções.
2. Escreva a entrada no topo do `CHANGELOG.md`, para quem joga. Um teste confere se ela e o `package.json` têm a mesma versão.
3. Depois de publicar, crie a tag e a release: `gh release create v1.4.0 --title v1.4.0 --notes "..."`.

A tela de início lê a versão do `package.json`.

## Origem

O jogo parte do código do [Jump Tails](https://github.com/GabrielPontess/jump-tails-game), projeto anterior do mesmo autor. A katana é a primeira regra própria. Também mudaram a personagem, os textos e as animações.
