import type { Texts } from '../texts';
import { isTouchDevice } from './device';
import type { MatchResult, NickProblem, Ranking, RankingEntry, RankingList } from './ranking';

interface Elements {
  /** Avisos do jogo para o leitor de tela. */
  readonly status: HTMLElement;
  /** Abre o painel na tela de início. */
  readonly open: HTMLButtonElement;
  /** Abre o painel na derrota e mostra a posição ou por que a partida não pontuou. */
  readonly result: HTMLButtonElement;
  readonly dialog: HTMLDialogElement;
  readonly title: HTMLElement;
  readonly message: HTMLElement;
  readonly form: HTMLFormElement;
  readonly label: HTMLElement;
  readonly nick: HTMLInputElement;
  readonly save: HTMLButtonElement;
  readonly list: HTMLElement;
  readonly change: HTMLButtonElement;
  readonly close: HTMLButtonElement;
}

/** Botões e painel do ranking. Quem decide quando cada botão aparece é o jogo. */
export class RankingPanel {
  /** O que aconteceu com a última partida. */
  private result: MatchResult | null = null;
  /** Pontos da última partida, ou `null` se nenhuma terminou. */
  private score: number | null = null;
  /** Por que o nick não foi salvo. */
  private nickProblem: NickProblem | null = null;
  private list: RankingList | 'offline' | null = null;
  private isChangingNick = false;
  /** O fim de jogo já apareceu. Antes disso, o painel não abre por cima da queda. */
  private isOver = false;
  /** A partida terminou, e a API ainda não respondeu. */
  private isFinishing = false;
  /** Muda a cada partida, para a resposta de uma antiga não aparecer na atual. */
  private match = 0;
  /** Muda a cada vez que o painel abre, para ele não mostrar a recusa de um nick antigo. */
  private opening = 0;
  /** Muda a cada pedido da lista, para uma resposta atrasada não apagar a mais nova. */
  private request = 0;

  constructor(
    private readonly elements: Elements,
    private readonly ranking: Ranking,
    private texts: Texts['ranking'],
  ) {
    const { open, result, dialog, form, nick, change, close } = elements;
    for (const button of [open, result]) {
      button.addEventListener('click', (event) => {
        // Depois de um clique com o mouse, devolve o espaço para o pulo ao fechar.
        if (event.detail > 0) button.blur();
        this.show();
      });
    }
    close.addEventListener('click', () => {
      dialog.close();
    });
    change.addEventListener('click', () => {
      this.isChangingNick = true;
      nick.value = this.ranking.nick ?? '';
      this.render();
      nick.focus();
      nick.select();
    });
    nick.addEventListener('input', () => {
      // Na derrota, quem ainda apertava o espaço para pular escreve no campo sem querer.
      if (nick.value.startsWith(' ')) nick.value = nick.value.trimStart();
      this.nickProblem = null;
      this.render();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.saveNick();
    });
    this.render();
  }

  setTexts(texts: Texts['ranking']): void {
    this.texts = texts;
    this.render();
  }

  /** Se recarregar a página agora perderia pontos. */
  get isWaiting(): boolean {
    return this.isFinishing || this.ranking.isWaiting;
  }

  startMatch(): void {
    this.match++;
    this.isOver = false;
    this.result = null;
    this.score = null;
    this.ranking.startMatch();
    this.render();
  }

  async finishMatch(score: number): Promise<void> {
    const match = this.match;
    this.score = score;
    this.isFinishing = true;
    const result = await this.ranking.finishMatch(score);
    this.isFinishing = false;
    if (match !== this.match) return;
    this.result = result;
    this.render();
    const { status } = this.elements;
    status.textContent = `${status.textContent} ${this.resultText()}`.trim();
    // O painel pode ter aberto antes de a resposta chegar.
    if (this.elements.dialog.open) await this.load();
    // O ranking só avisa que perdeu o nick na resposta, que pode chegar depois do fim da queda.
    else if (result === 'nick-lost' && this.isOver) this.askNick();
  }

  /** Na derrota, abre o painel para quem ainda não tem nick. */
  askNick(): void {
    this.isOver = true;
    if (this.elements.dialog.open || this.ranking.nick !== null) return;
    // Sem o código da partida, os pontos não entram, e o nick não os salvaria.
    if (this.result === 'not-started') return;
    this.show();
    // No celular, o foco abriria o teclado em cima do painel.
    if (!isTouchDevice()) this.elements.nick.focus();
  }

  private show(): void {
    this.opening++;
    this.isChangingNick = false;
    this.nickProblem = null;
    this.list = null;
    this.elements.dialog.showModal();
    void this.load();
    void this.sendPending();
  }

  /** Tenta de novo a partida que esperava o nick ou a conexão. */
  private async sendPending(): Promise<void> {
    const { match } = this;
    const result = await this.ranking.sendPending();
    if (result === null || match !== this.match) return;
    // O aviso de que a última partida não pontuou continua valendo.
    if (this.result === null || this.result === 'pending') {
      this.result = result;
      this.render();
    }
    if (typeof result === 'object') await this.load();
  }

  private async load(): Promise<void> {
    // O aviso de antes não vale enquanto tenta de novo.
    if (this.list === 'offline') this.list = null;
    this.render();
    const request = ++this.request;
    const list = await this.ranking.list();
    if (request !== this.request) return;
    this.list = list;
    this.render();
  }

  private async saveNick(): Promise<void> {
    const { dialog, nick, save, close } = this.elements;
    const { opening } = this;
    save.disabled = true;
    const problem = await this.ranking.saveNick(nick.value);
    save.disabled = false;
    const isSameOpening = dialog.open && opening === this.opening;
    if (problem) {
      if (!isSameOpening) return;
      this.nickProblem = problem;
      this.render();
      nick.focus();
      return;
    }
    this.isChangingNick = false;
    if (this.result === 'nick-lost') this.result = null;
    this.render();
    // O campo some, e o foco não pode sumir com ele.
    if (isSameOpening) close.focus();
    await Promise.all([this.load(), this.sendPending()]);
  }

  private render(): void {
    const { elements, list, texts } = this;
    const isAsking = this.ranking.nick === null || this.isChangingNick;
    elements.open.textContent = texts.title;
    elements.result.textContent = this.resultButtonText();
    elements.title.textContent = texts.title;
    elements.message.textContent = this.message();
    elements.form.hidden = !isAsking;
    elements.label.textContent = texts.pickNick;
    elements.save.textContent = this.isChangingNick ? texts.save : texts.join;
    elements.nick.setAttribute('aria-invalid', String(this.nickProblem !== null));
    elements.change.hidden = isAsking;
    elements.change.textContent = texts.changeNick;
    elements.close.textContent = texts.close;
    elements.list.replaceChildren(...(list && list !== 'offline' ? rows(list) : []));
  }

  private resultButtonText(): string {
    const { result, texts } = this;
    if (result === null) return texts.title;
    const detail =
      typeof result === 'object' ? texts.ordinal(result.position) : texts.shortProblems[result];
    // Quando não cabe em uma linha, só pode quebrar depois do título.
    return `${texts.title}: ${detail.replaceAll(' ', '\u00a0')}`;
  }

  private resultText(): string {
    const { result, texts } = this;
    if (result === null) return '';
    return typeof result === 'object' ? texts.position(result.position) : texts.problems[result];
  }

  private message(): string {
    const { list, nickProblem, result, texts } = this;
    const { nick } = this.ranking;
    if (nickProblem) return texts.problems[nickProblem];
    if (typeof result === 'string') return this.resultText();
    if (list === 'offline') return texts.problems.offline;
    if (nick === null && this.score !== null) return texts.scored(this.score);
    if (list === null) return texts.loading;
    if (list.me) return texts.position(list.me.position);
    if (nick !== null) return texts.nickSaved(nick);
    return list.players.length === 0 ? texts.empty : '';
  }
}

/** Os melhores e, no fim, a própria pessoa, se ela estiver fora deles. */
function rows({ players, me }: RankingList): HTMLElement[] {
  const isListed = me !== null && players.some(({ nick }) => nick === me.nick);
  const items = players.map((entry) => row(entry, entry.nick === me?.nick));
  if (me && !isListed) {
    const last = row(me, true);
    last.classList.add('apart');
    items.push(last);
  }
  return items;
}

function row({ position, nick, score }: RankingEntry, isMe: boolean): HTMLElement {
  const item = document.createElement('li');
  if (isMe) item.setAttribute('aria-current', 'true');
  // O CSS troca o número pela medalha. O leitor de tela continua lendo a posição.
  if (position <= 3) item.dataset.medal = String(position);
  for (const value of [position, nick, score]) {
    const cell = document.createElement('span');
    // O nick vem de outra pessoa: entra como texto, e nunca como HTML.
    cell.textContent = String(value);
    item.append(cell, ' ');
  }
  return item;
}
