import type { Texts } from '../texts';
import { isTouchDevice } from './device';

/** Só o iPhone e o iPad têm `standalone`: `true` no app da tela de início, `false` no navegador. */
const { standalone } = navigator as Navigator & {
  readonly standalone?: boolean;
};

/**
 * Se o jogo abriu como app instalado. Lido uma vez, na abertura: depois, a tela cheia do navegador
 * também contaria como `fullscreen`.
 */
export const isInstalled =
  standalone === true ||
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

/** Evento do Chrome e do Edge, que ainda não está nos tipos do TypeScript. */
interface InstallPromptEvent extends Event {
  readonly prompt: () => Promise<unknown>;
}

interface Elements {
  readonly open: HTMLButtonElement;
  readonly dialog: HTMLDialogElement;
  readonly title: HTMLElement;
  readonly steps: HTMLElement;
  readonly warning: HTMLElement;
  readonly close: HTMLButtonElement;
}

/**
 * Botão de instalar. Abre o convite do sistema ou, no iPhone, que não o oferece, um painel com as
 * instruções. Crie antes do carregamento: o navegador avisa cedo que dá para instalar.
 */
export class InstallPanel {
  /** Aviso do navegador. Cada um só abre o convite uma vez. */
  private offer: InstallPromptEvent | undefined;
  private readonly needsSteps = standalone !== undefined && isTouchDevice();

  constructor(
    private readonly elements: Elements,
    texts: Texts['install'],
  ) {
    const { open, dialog, close } = elements;
    window.addEventListener('beforeinstallprompt', (event) => {
      // O convite fica no botão do jogo, e não na barra do navegador.
      event.preventDefault();
      this.offer = event as InstallPromptEvent;
    });
    window.addEventListener('appinstalled', () => {
      this.offer = undefined;
    });
    open.addEventListener('click', (event) => {
      // Depois de um clique com o mouse, devolve o espaço para o pulo.
      if (event.detail > 0) open.blur();
      if (this.needsSteps) dialog.showModal();
      else void this.prompt();
    });
    close.addEventListener('click', () => {
      dialog.close();
    });
    this.setTexts(texts);
  }

  get isAvailable(): boolean {
    return !isInstalled && (this.needsSteps || this.offer !== undefined);
  }

  setTexts(texts: Texts['install']): void {
    const { open, title, steps, warning, close } = this.elements;
    // O botão é só um ícone.
    open.title = texts.title;
    open.setAttribute('aria-label', texts.title);
    title.textContent = texts.title;
    steps.textContent = texts.steps;
    warning.textContent = texts.warning;
    close.textContent = texts.close;
  }

  private async prompt(): Promise<void> {
    const { offer } = this;
    this.offer = undefined;
    await offer?.prompt();
  }
}
