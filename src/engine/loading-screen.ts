import type { Texts } from '../texts';
import { isTouchDevice } from './device';
import { nextStep, type Loader } from './loader';

/** Depois deste tempo, em ms, dá para jogar sem esperar a trilha. */
const PATIENCE = 15_000;
/** Tempo de cada dica na tela, em ms. Dá para ler a mais longa sem pressa. */
const TIP_TIME = 6000;

export interface LoadingElements {
  bar: HTMLElement;
  percent: HTMLElement;
  text: HTMLElement;
  tip: HTMLElement;
  retry: HTMLButtonElement;
  skip: HTMLButtonElement;
}

/** Mostra o andamento até tudo ficar pronto ou a pessoa escolher jogar sem o resto. */
export function showLoading(
  elements: LoadingElements,
  texts: Texts['loading'],
  createLoader: (onChange: () => void) => Loader,
): Promise<void> {
  const { bar, percent, text, tip, retry, skip } = elements;
  bar.setAttribute('aria-label', texts.bar);
  retry.textContent = texts.retry;

  const tips = texts.tips(isTouchDevice());
  // Começa em qualquer uma, para cada visita mostrar uma diferente.
  let current = Math.floor(Math.random() * tips.length);
  const showTip = (): void => {
    tip.textContent = `${texts.tip}: ${tips[current % tips.length] ?? ''}`;
    current++;
  };
  showTip();
  const tipTimer = setInterval(showTip, TIP_TIME);

  return new Promise((resolve) => {
    let slow = false;
    let finished = false;
    const finish = (): void => {
      finished = true;
      clearTimeout(timer);
      clearInterval(tipTimer);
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
      // Os botões aparecem no lugar da dica.
      tip.hidden = !retry.hidden || !skip.hidden;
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
