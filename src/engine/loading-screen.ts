import type { Texts } from '../texts';
import { nextStep, type Loader } from './loader';

/** Depois deste tempo, em ms, dá para jogar sem esperar a trilha. */
const PATIENCE = 15_000;

export interface LoadingElements {
  bar: HTMLElement;
  percent: HTMLElement;
  text: HTMLElement;
  retry: HTMLButtonElement;
  skip: HTMLButtonElement;
}

/** Mostra o andamento até tudo ficar pronto ou a pessoa escolher jogar sem o resto. */
export function showLoading(
  elements: LoadingElements,
  texts: Texts['loading'],
  createLoader: (onChange: () => void) => Loader,
): Promise<void> {
  const { bar, percent, text, retry, skip } = elements;
  bar.setAttribute('aria-label', texts.bar);
  retry.textContent = texts.retry;

  return new Promise((resolve) => {
    let slow = false;
    let finished = false;
    const finish = (): void => {
      finished = true;
      clearTimeout(timer);
      resolve();
    };
    const update = (): void => {
      // A trilha pode continuar baixando com o jogo já aberto.
      if (finished) return;
      const step = nextStep(
        {
          sprites: loader.status('sprites'),
          sounds: loader.status('sounds'),
          music: loader.status('music'),
        },
        slow,
      );
      const value = String(Math.floor(loader.progress * 100));
      bar.style.setProperty('--progress', `${value}%`);
      bar.setAttribute('aria-valuenow', value);
      percent.textContent = `${value}%`;
      // Só troca quando muda, para o leitor de tela não repetir.
      if (text.textContent !== texts.steps[step]) text.textContent = texts.steps[step];
      retry.hidden = step !== 'blocked' && step !== 'incomplete';
      skip.hidden = step !== 'incomplete' && step !== 'slowMusic';
      skip.textContent = step === 'slowMusic' ? texts.skipMusic : texts.skip;
      if (step === 'done') finish();
    };

    const loader = createLoader(update);
    const timer = setTimeout(() => {
      slow = true;
      update();
    }, PATIENCE);
    retry.onclick = () => {
      loader.start();
    };
    skip.onclick = finish;
    loader.start();
  });
}
