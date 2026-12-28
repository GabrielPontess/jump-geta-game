import type { Texts } from '../texts';
import type { MatchResult, Ranking, RankingEntry, RankingList, RankingProblem } from './ranking';

interface Elements {
  /** Abre o painel. Na derrota, mostra também a posição. */
  readonly open: HTMLButtonElement;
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

/** Botão e painel do ranking. Quem decide quando o botão aparece é o jogo. */
export class RankingPanel {
  /** O que aconteceu com a última partida. */
  private result: MatchResult | null = null;
  /** Por que o nick não foi salvo. */
  private nickProblem: RankingProblem | null = null;
  private list: RankingList | 'offline' | null = null;
  private isChangingNick = false;
  /** Muda a cada partida, para a resposta de uma antiga não aparecer na atual. */
  private match = 0;

  constructor(
    private readonly elements: Elements,
    private readonly ranking: Ranking,
    private texts: Texts['ranking'],
  ) {
    const { open, dialog, form, nick, change, close } = elements;
    open.addEventListener('click', (event) => {
      // Depois de um clique com o mouse, devolve o espaço para o pulo ao fechar.
      if (event.detail > 0) open.blur();
      this.show();
    });
    close.addEventListener('click', () => {
      dialog.close();
    });
    change.addEventListener('click', () => {
      this.isChangingNick = true;
      nick.value = this.ranking.nick ?? '';
      this.render();
      nick.select();
    });
    nick.addEventListener('input', () => {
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

  startMatch(): void {
    this.match++;
    this.result = null;
    this.ranking.startMatch();
    this.render();
  }

  async finishMatch(score: number): Promise<void> {
    const match = this.match;
    const result = await this.ranking.finishMatch(score);
    if (match !== this.match) return;
    this.result = result;
    this.render();
    // A pessoa pode ter aberto o painel antes de a resposta chegar.
    if (this.elements.dialog.open) await this.load();
  }

  private show(): void {
    this.isChangingNick = false;
    this.nickProblem = null;
    this.list = null;
    this.elements.dialog.showModal();
    void this.load();
  }

  private async load(): Promise<void> {
    // O aviso de antes não vale enquanto tenta de novo.
    if (this.list === 'offline') this.list = null;
    this.render();
    this.list = await this.ranking.list();
    this.render();
  }

  private async saveNick(): Promise<void> {
    const { nick, save, close } = this.elements;
    const { match } = this;
    const previous = this.ranking.nick;
    save.disabled = true;
    const result = await this.ranking.saveNick(nick.value);
    save.disabled = false;
    const isSaved = typeof result !== 'string' || this.ranking.nick !== previous;
    if (isSaved) {
      this.isChangingNick = false;
      if (result && match === this.match) this.result = result;
      this.render();
      // O campo some, e o foco não pode sumir com ele.
      if (this.elements.dialog.open) close.focus();
      await this.load();
    } else {
      this.nickProblem = result;
      this.render();
    }
  }

  private render(): void {
    const { elements, list, result, texts } = this;
    const isAsking = this.ranking.nick === null || this.isChangingNick;
    const position = result && typeof result === 'object' ? result.position : null;
    elements.open.textContent =
      position === null ? texts.title : `${texts.title}: ${texts.ordinal(position)}`;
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

  private message(): string {
    const { list, nickProblem, result, texts } = this;
    if (nickProblem) return texts.problems[nickProblem];
    if (result === 'offline') return texts.offlineMatch;
    if (typeof result === 'string') return texts.problems[result];
    if (list === null) return texts.loading;
    if (list === 'offline') return texts.problems.offline;
    if (list.me) return texts.position(list.me.position);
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
  for (const value of [position, nick, score]) {
    const cell = document.createElement('span');
    // O nick vem de outra pessoa: entra como texto, e nunca como HTML.
    cell.textContent = String(value);
    item.append(cell, ' ');
  }
  return item;
}
