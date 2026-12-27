# Tela de carregamento

Aprovado em 27/12/2026.

**Por quê:** os sons só começavam a baixar no primeiro toque, então a partida podia começar muda. A tela ficava vazia enquanto os sprites baixavam.

## O que faz

- Aparece antes do script do jogo e some quando tudo está pronto.
- A barra segue os bytes baixados.
- Fonte, sprites, vozes, efeitos e trilha ficam prontos antes da tela inicial.
- Cada arquivo tem até 3 tentativas. Uma conexão parada por 20 s conta como falha.
- Sprite falhou: "Tentar de novo". Som falhou: também "Jogar assim mesmo".
- Depois de 15 s, se só faltar a trilha: "Jogar sem esperar a música". Ela entra quando chegar.
- Com o som desligado, a trilha não baixa. Ao religar, ela baixa.
- No primeiro comando, o som abre ainda na tela inicial, e a partida começa em seguida.
- Se o próprio script falhar, a tela avisa e oferece recarregar.

Fora do escopo: jogar offline.

## Caminhos

- **Baixar pelo jogo, com progresso (escolhido):** mostra a barra, repete o que falhou e já decodifica.
- **`<link rel="preload">`:** menos código, mas sem progresso nem tratamento de falha.
- **Service worker:** joga offline, mas não resolve a primeira visita e dá mais trabalho.

## Partes

1. `src/engine/loader.ts`: fila de downloads, tentativas, progresso e `nextStep`, que decide o que a tela oferece. Testes em `tests/loader.test.ts`.
2. `src/engine/assets.ts` e `src/engine/audio.ts`: descrevem o que baixar e recebem o arquivo pronto.
3. `src/engine/loading-screen.ts`, `index.html` e `src/style.css`: a tela.
4. `src/main.ts`: carrega e só então monta o jogo.
5. `e2e/loading.spec.ts`: carregamento normal, trilha lenta, falha de sprite, de som e de script, som desligado.
