import { nextStep, type Loader, type Step } from './loader';

/** Depois deste tempo, em ms, dá para jogar sem esperar a trilha. */
const PATIENCE = 15_000;

const TEXTS: Record<Step, string> = {
  sprites: 'Carregando os sprites...',
  sounds: 'Carregando os sons...',
  music: 'Carregando a trilha...',
  slowMusic: 'Carregando a trilha...',
  blocked: 'Não foi possível carregar os sprites.',
  incomplete: 'Alguns sons não carregaram.',
  done: 'Tudo pronto!',
};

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
  createLoader: (onChange: () => void) => Loader,
): Promise<void> {
  const { bar, percent, text, retry, skip } = elements;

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
      if (text.textContent !== TEXTS[step]) text.textContent = TEXTS[step];
      retry.hidden = step !== 'blocked' && step !== 'incomplete';
      skip.hidden = step !== 'incomplete' && step !== 'slowMusic';
      skip.textContent = step === 'slowMusic' ? 'Jogar sem esperar a música' : 'Jogar assim mesmo';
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
