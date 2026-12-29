import type { Game } from '../core/game';
import type { Texts } from '../texts';

interface Elements {
  readonly pause: HTMLElement;
  readonly pauseTitle: HTMLElement;
  readonly resume: HTMLButtonElement;
  readonly restart: HTMLButtonElement;
  readonly quit: HTMLButtonElement;
  readonly over: HTMLElement;
  readonly overTitle: HTMLElement;
  readonly score: HTMLElement;
  readonly best: HTMLElement;
  readonly gems: HTMLElement;
  readonly again: HTMLButtonElement;
}

interface Actions {
  /** O comando do jogo: continua a partida pausada ou começa outra depois da derrota. */
  readonly press: () => void;
  readonly restart: () => void;
  readonly quit: () => void;
}

/** O clique que traz a janela de volta chega junto com o foco dela. Tempo em ms. */
const RETURN_TIME = 300;

/**
 * Painéis de pausa e de fim de jogo. Eles não prendem o teclado: o espaço e o toque fora dos
 * botões continuam sendo do jogo.
 */
export class MatchPanels {
  private focusedAt = -Infinity;

  constructor(
    private readonly elements: Elements,
    actions: Actions,
    private texts: Texts,
  ) {
    const { resume, restart, quit, again } = elements;
    window.addEventListener('focus', ({ timeStamp }) => {
      this.focusedAt = timeStamp;
    });
    resume.addEventListener('click', actions.press);
    again.addEventListener('click', actions.press);
    this.onDeliberateClick(restart, actions.restart);
    this.onDeliberateClick(quit, actions.quit);
    this.setTexts(texts);
  }

  setTexts(texts: Texts): void {
    this.texts = texts;
    const { elements } = this;
    elements.pauseTitle.textContent = texts.pause.title;
    elements.resume.textContent = texts.pause.resume;
    elements.restart.textContent = texts.pause.restart;
    elements.quit.textContent = texts.pause.quit;
    elements.overTitle.textContent = texts.gameOver;
    elements.again.textContent = texts.playAgain;
  }

  /** Mostra o painel da fase. Devolve se o de fim de jogo acabou de abrir. */
  update(game: Game): boolean {
    const { pause, over } = this.elements;
    pause.hidden = game.phase !== 'paused';
    // Espera a queda de Ceci aparecer antes de cobrir a tela.
    const isOpening = over.hidden && game.canRestart;
    if (isOpening) this.showResult(game);
    over.hidden = !game.canRestart;
    return isOpening;
  }

  private showResult(game: Game): void {
    const { elements, texts } = this;
    elements.score.textContent = texts.points(game.score);
    elements.best.textContent = game.isNewBest ? texts.newBest : `${texts.best}: ${game.best}`;
    elements.gems.textContent = texts.gems(game.gemCount);
  }

  /** Trocar de janela pausa o jogo. O clique da volta não pode custar a partida. */
  private onDeliberateClick(button: HTMLButtonElement, action: () => void): void {
    let isReturning = false;
    button.addEventListener('pointerdown', ({ timeStamp }) => {
      isReturning = timeStamp - this.focusedAt < RETURN_TIME;
    });
    button.addEventListener('click', ({ detail }) => {
      // Pelo teclado, `detail` é 0, e não houve toque antes.
      if (detail === 0 || !isReturning) action();
    });
  }
}
