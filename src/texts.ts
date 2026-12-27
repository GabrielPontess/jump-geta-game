import type { Step } from './engine/loader';

/** Idiomas do jogo. As falas de cada um ficam em `src/voices`. */
export type Language = 'pt' | 'en';

/** Título e linhas de baixo. */
export type Message = readonly [string, ...string[]];

/** Tudo o que a pessoa lê, no placar, nos botões e no leitor de tela. */
export interface Texts {
  /** Código do idioma da página. */
  readonly locale: string;
  readonly language: string;
  readonly canvas: string;
  readonly help: (isTouch: boolean) => string;
  /** Para onde o número da versão leva. */
  readonly changes: string;
  readonly score: string;
  readonly best: string;
  readonly points: (score: number) => string;
  readonly gems: (count: number) => string;
  readonly newBest: string;
  readonly ready: (isTouch: boolean) => Message;
  readonly paused: (isTouch: boolean) => Message;
  readonly gameOver: string;
  readonly tryAgain: (isTouch: boolean) => string;
  readonly sound: { readonly on: string; readonly off: string };
  readonly fullscreen: { readonly enter: string; readonly exit: string };
  readonly share: {
    readonly button: string;
    readonly saved: string;
    readonly message: (score: number) => string;
  };
  readonly loading: {
    readonly bar: string;
    readonly steps: Readonly<Record<Step, string>>;
    readonly broken: string;
    readonly retry: string;
    readonly skip: string;
    readonly skipMusic: string;
  };
  /** Avisos que só o leitor de tela lê. */
  readonly status: {
    readonly started: string;
    readonly resumed: string;
    readonly paused: string;
    readonly slashed: string;
    readonly charged: string;
    readonly died: (score: number, best: number) => string;
  };
}

const pt: Texts = {
  locale: 'pt-BR',
  language: 'Idioma',
  canvas:
    'Jump Geta: pule as caixas, os espinhos e os gambás, e fique no chão quando a águia passar',
  help: (isTouch) =>
    isTouch
      ? 'Toque para pular. Deite o aparelho para ver mais longe.'
      : 'Espaço, seta para cima ou toque para pular. P pausa. M liga e desliga o som.',
  changes: 'ver o que mudou',
  score: 'Pontos',
  best: 'Recorde',
  points: (score) => `${score} pontos`,
  gems: (count) => `${count} ${count === 1 ? 'gema' : 'gemas'}`,
  newBest: 'Novo recorde!',
  ready: (isTouch) => [
    'Jump Geta!',
    isTouch ? 'Toque para começar' : 'Espaço ou toque para começar',
    isTouch ? 'No ar, toque de novo: pulo duplo' : 'Aperte de novo no ar para o pulo duplo',
    'Carregada, a katana corta uma batida',
  ],
  paused: (isTouch) => [
    'Pausado',
    isTouch ? 'Toque para continuar' : 'Espaço ou toque para continuar',
  ],
  gameOver: 'Fim de jogo',
  tryAgain: (isTouch) =>
    isTouch ? 'Toque para tentar de novo' : 'Espaço ou toque para tentar de novo',
  sound: { on: 'Som: ligado', off: 'Som: desligado' },
  fullscreen: { enter: 'Tela cheia', exit: 'Sair da tela cheia' },
  share: {
    button: 'Compartilhar',
    saved: 'Imagem salva',
    message: (score) => `Fiz ${score} pontos no Jump Geta. Consegue passar?`,
  },
  loading: {
    bar: 'Carregamento',
    steps: {
      sprites: 'Carregando os sprites...',
      sounds: 'Carregando os sons...',
      music: 'Carregando a trilha...',
      slowMusic: 'Carregando a trilha...',
      blocked: 'Não foi possível carregar os sprites.',
      incomplete: 'Alguns sons não carregaram.',
      done: 'Tudo pronto!',
    },
    broken: 'Não foi possível abrir o jogo.',
    retry: 'Tentar de novo',
    skip: 'Jogar assim mesmo',
    skipMusic: 'Jogar sem esperar a música',
  },
  status: {
    started: 'Partida iniciada.',
    resumed: 'Partida retomada.',
    paused: 'Jogo pausado.',
    slashed: 'Ceci cortou o obstáculo. A katana está recarregando.',
    charged: 'Katana carregada.',
    died: (score, best) => `Fim de jogo. ${score} pontos. Recorde: ${best}.`,
  },
};

const en: Texts = {
  locale: 'en-US',
  language: 'Language',
  canvas:
    'Jump Geta: jump over the crates, spikes and opossums, and stay on the ground when the eagle flies by',
  help: (isTouch) =>
    isTouch
      ? 'Tap to jump. Turn the device sideways to see further ahead.'
      : 'Space, up arrow or tap to jump. P pauses. M turns the sound on and off.',
  changes: 'see what changed',
  score: 'Score',
  best: 'Best',
  points: (score) => `${score} points`,
  gems: (count) => `${count} ${count === 1 ? 'gem' : 'gems'}`,
  newBest: 'New record!',
  ready: (isTouch) => [
    'Jump Geta!',
    isTouch ? 'Tap to start' : 'Space or tap to start',
    isTouch ? 'Tap again in the air: double jump' : 'Press again in the air to double jump',
    'A charged katana cuts one hit',
  ],
  paused: (isTouch) => ['Paused', isTouch ? 'Tap to continue' : 'Space or tap to continue'],
  gameOver: 'Game over',
  tryAgain: (isTouch) => (isTouch ? 'Tap to try again' : 'Space or tap to try again'),
  sound: { on: 'Sound: on', off: 'Sound: off' },
  fullscreen: { enter: 'Full screen', exit: 'Exit full screen' },
  share: {
    button: 'Share',
    saved: 'Image saved',
    message: (score) => `I scored ${score} points in Jump Geta. Can you beat me?`,
  },
  loading: {
    bar: 'Loading',
    steps: {
      sprites: 'Loading sprites...',
      sounds: 'Loading sounds...',
      music: 'Loading music...',
      slowMusic: 'Loading music...',
      blocked: 'Could not load the sprites.',
      incomplete: 'Some sounds did not load.',
      done: 'All set!',
    },
    broken: 'Could not open the game.',
    retry: 'Try again',
    skip: 'Play anyway',
    skipMusic: 'Play without the music',
  },
  status: {
    started: 'Game started.',
    resumed: 'Game resumed.',
    paused: 'Game paused.',
    slashed: 'Ceci cut the obstacle. The katana is recharging.',
    charged: 'Katana charged.',
    died: (score, best) => `Game over. ${score} points. Best: ${best}.`,
  },
};

export const TEXTS: Readonly<Record<Language, Texts>> = { pt, en };
