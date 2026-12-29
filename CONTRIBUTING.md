# Como contribuir

Toda mudança entra por pull request. Ninguém envia commit direto para a `main`, porque cada merge nela publica o jogo.

## Antes de começar

- **Ideia nova ou mudança grande:** abra uma [issue](https://github.com/GabrielPontess/jump-geta-game/issues) e combine antes de programar. Veja também as [ideias já anotadas](docs/ideias.md).
- **Correção pequena:** pode abrir o PR direto.
- **Primeira vez no código:** leia [como o jogo funciona](docs/arquitetura.md).

## Preparar

Precisa do Node 22.12 ou mais novo. Se você não é colaborador do repositório, faça um fork e clone o seu.

```
npm ci
npm run dev
```

O ranking depende de uma API à parte. Sem ela, só o ranking fica fora do ar no seu computador.

## Fazer a mudança

1. Crie uma branch a partir da `main`, com o tipo e um nome curto: `feat/nome-curto`, `fix/nome-curto` ou `docs/nome-curto`.
2. Ponha cada coisa no seu lugar:
   - regras do jogo em `src/core`, sem usar o navegador;
   - números em `src/config.ts`;
   - textos da tela em `src/texts.ts`, em português e inglês.
3. Escreva o teste junto: regra em `tests/`, tela em `e2e/`.
4. Arte, som e fonte precisam ser seus ou ter licença que permita o uso no jogo. Diga qual é no PR e dê o crédito no `README.md`.
5. Não envie chave, senha nem o arquivo `.env`.

## Commits

Prefixo e texto em português, com verbo que diz o que o commit faz:

```
feat: adiciona pontos por corte
fix: corrige a pausa no ranking
```

Os prefixos e o efeito de cada um na versão estão em [Commits e versões](docs/arquitetura.md#commits-e-versões).

## Testar

```
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
```

Se o `lint` reclamar de formatação, rode `npm run format`. O GitHub repete esses testes no PR, e ele só entra com tudo verde.

## Abrir o PR

- **Título:** no mesmo padrão dos commits.
- **Descrição:** o que muda, por quê, o que você testou e o que ficou pendente. Se mudou a tela, inclua uma imagem.
- **Versão:** se muda algo para quem joga, suba a versão e escreva a entrada no `CHANGELOG.md`, em um commit separado: `chore: atualiza a versão para 2.2.0`.
- **Aprovação:** Gabriel revisa e aprova. Se você enviar outro commit depois disso, o PR precisa de uma aprovação nova.
- **Merge:** por rebase. Seus commits vão para a `main` como você escreveu, então deixe o histórico limpo.

## Licença

O código que você envia entra sob a [GPL-3.0](LICENSE), a mesma do jogo. A arte própria e a personagem têm [direitos reservados](README.md#licença).
