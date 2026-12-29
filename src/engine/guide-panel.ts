import type { GuideIcon, GuideRow, GuideSection, Texts } from '../texts';
import { isTouchDevice } from './device';

interface Elements {
  readonly open: HTMLButtonElement;
  readonly dialog: HTMLDialogElement;
  readonly title: HTMLElement;
  /** Só ele rola. O título e o botão de fechar ficam sempre à vista. */
  readonly content: HTMLElement;
  readonly close: HTMLButtonElement;
}

/** Botão e painel "Como jogar". Quem decide quando o botão aparece é o jogo. */
export class GuidePanel {
  constructor(
    private readonly elements: Elements,
    private readonly portrait: (icon: GuideIcon) => HTMLCanvasElement,
    private texts: Texts['guide'],
  ) {
    const { open, dialog, close } = elements;
    open.addEventListener('click', (event) => {
      // Depois de um clique com o mouse, devolve o espaço para o pulo ao fechar.
      if (event.detail > 0) open.blur();
      this.show();
    });
    close.addEventListener('click', () => {
      dialog.close();
    });
    this.setTexts(texts);
  }

  setTexts(texts: Texts['guide']): void {
    this.texts = texts;
    const { open, title, close } = this.elements;
    open.textContent = texts.title;
    title.textContent = texts.title;
    close.textContent = texts.close;
  }

  private show(): void {
    const { dialog, content } = this.elements;
    const sections = this.texts.sections(isTouchDevice());
    content.replaceChildren(...sections.map((section) => this.section(section)));
    dialog.showModal();
    content.scrollTop = 0;
  }

  private section({ title, intro, rows }: GuideSection): HTMLElement {
    const section = document.createElement('section');
    section.append(textElement('h3', title));
    if (intro) section.append(textElement('p', intro));
    const list = document.createElement('ul');
    list.append(...rows.map((row) => this.row(row)));
    section.append(list);
    return section;
  }

  private row({ icon, name, action, text }: GuideRow): HTMLElement {
    const item = document.createElement('li');
    if (icon) {
      const picture = document.createElement('span');
      picture.className = 'guide-picture';
      const canvas = this.portrait(icon);
      // O CSS amplia o desenho a partir do tamanho dele.
      canvas.style.setProperty('--width', String(canvas.width));
      canvas.setAttribute('aria-hidden', 'true');
      picture.append(canvas);
      item.append(picture);
    }
    const words = document.createElement('div');
    words.append(textElement('strong', name));
    if (action) words.append(textElement('em', action));
    words.append(textElement('p', text));
    item.append(words);
    return item;
  }
}

function textElement(tag: 'h3' | 'p' | 'strong' | 'em', text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
