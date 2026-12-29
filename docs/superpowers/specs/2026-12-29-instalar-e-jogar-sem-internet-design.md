# Instalar o jogo e jogar sem internet

Aprovado em 29/12/2026. Sai na versão 2.1.0.

**Por quê:** ter o Jump Geta como app no celular e no computador, com ícone e tela cheia, sem loja e sem trocar de stack. Quem joga pelo navegador também ganha: da segunda visita em diante, o jogo abre do aparelho.

## O que faz

- **Instala** no Android e no computador, pelo Chrome e pelo Edge, e no iPhone, pelo menu Compartilhar.
- **Abre sem internet** depois da primeira visita, com a trilha. Só o ranking fica fora do ar.
- **Convite:** um ícone pequeno, sem texto, no canto da tela de início, ao lado das bandeiras. Ele não entra no grupo do meio, para não poluir o menu. No iPhone, que não deixa a página instalar, ele abre as instruções.
- **App instalado:** abre em tela cheia e deitado, sem o botão de tela cheia e sem o convite.
- **Versão nova:** o jogo procura ao abrir e quando a pessoa volta para ele. Ao achar, baixa só o que mudou e mostra "Atualizar" na tela de início e no fim de jogo. Nunca no meio da partida. Quem não toca recebe a versão quando fecha o jogo.

Fora do escopo: lojas de aplicativo, avisos no celular e levar o nick de um aparelho para outro.

## Limites

- **iPhone:** o app não divide dados com o Safari. O nick e o recorde não vão junto, e o nick antigo é recusado, porque já tem dono. As instruções avisam. O jogo também não deita sozinho.
- **Versões antigas convivem com a nova** por alguns dias. Se os pontos passarem a valer mais, a API sai antes do jogo, como já é hoje. Se passarem a valer menos, a API precisa saber a versão do jogo, o que ainda não existe.

## Caminhos

- **`vite-plugin-pwa` (escolhido):** gera o manifesto e a lista de arquivos a cada build. É uma dependência só de desenvolvimento, mas traz mais de 300 pacotes junto.
- **Service worker escrito à mão:** sem dependência, mas a lista de arquivos e a troca de versão viram código nosso para manter.
- **Só o manifesto:** instala, mas não abre sem internet.

Aviso de versão nova:

- **Botão (escolhido):** a pessoa decide quando recarregar.
- **Recarregar sozinho na tela de início:** atualiza mais gente, mas a tela pisca sem explicação.

## Partes

1. `scripts/build-art.mjs`: ícones a partir da arte de Ceci com a katana e a gema. O da aba, os de 192 e 512 px, um com folga para o Android recortar e um para o iPhone.
2. `vite.config.ts` e `index.html`: manifesto e lista de arquivos guardados.
3. `src/engine/audio.ts`: a trilha passa a ter o conteúdo no nome do arquivo, como as falas. Sem isso, ela baixaria duas vezes na primeira visita.
4. `src/engine/install-panel.ts`: convite, instruções do iPhone e se o jogo está instalado.
5. `src/engine/updates.ts`: registro, procura e troca de versão.
6. `src/main.ts`, `src/texts.ts` e `src/style.css`: o botão e o painel, em português e inglês.
7. Testes em `e2e/pwa.spec.ts`: abrir sem rede, atualizar, instalar e as instruções do iPhone. Os outros testes rodam sem o service worker, para continuar controlando a rede.
8. `docs/arquitetura.md`, `docs/ideias.md`, `CHANGELOG.md` e `package.json`.

## Precisa de prova

- Instalação, tela deitada e troca de versão em um Android e em um iPhone de verdade.
