import type { Step } from './engine/loader';
import type { MatchProblem, NickProblem } from './engine/ranking';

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
  readonly ranking: {
    readonly title: string;
    readonly ordinal: (position: number) => string;
    readonly position: (position: number) => string;
    /** Pontos da partida que espera um nick. */
    readonly scored: (score: number) => string;
    readonly loading: string;
    readonly empty: string;
    readonly pickNick: string;
    readonly join: string;
    readonly changeNick: string;
    readonly save: string;
    readonly close: string;
    /** A pessoa tem nick, mas ainda não pontuou. */
    readonly nickSaved: (nick: string) => string;
    readonly problems: Readonly<Record<NickProblem | MatchProblem, string>>;
    /** Os mesmos avisos, no espaço que sobra no botão. */
    readonly shortProblems: Readonly<Record<MatchProblem, string>>;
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
  ranking: {
    title: 'Ranking',
    ordinal: (position) => `${position}º`,
    position: (position) => `Você está em ${position}º`,
    scored: (score) => `Você fez ${score} pontos.`,
    loading: 'Carregando...',
    empty: 'Ninguém pontuou ainda.',
    pickNick: 'Escolha um nick',
    join: 'Entrar no ranking',
    changeNick: 'Trocar nick',
    save: 'Salvar',
    close: 'Fechar',
    nickSaved: (nick) => `Nick salvo: ${nick}. Jogue para entrar na lista.`,
    problems: {
      offline: 'Sem conexão com o ranking.',
      'not-started': 'Sem conexão com o ranking. A partida não pontuou.',
      pending: 'Sem conexão com o ranking. O jogo vai reenviar a partida.',
      'match-expired': 'Cada partida vale por 30 min. Esta não pontuou.',
      'nick-lost': 'O ranking não achou o seu nick. Escolha de novo.',
      rejected: 'O servidor não aceitou esta partida.',
      'nick-invalid': 'Use de 3 a 12 letras e números.',
      'nick-blocked': 'Escolha outro nick.',
      'nick-taken': 'Esse nick já tem dono.',
    },
    shortProblems: {
      'not-started': 'não pontuou',
      pending: 'vai reenviar',
      'match-expired': 'não pontuou',
      rejected: 'não pontuou',
      'nick-lost': 'sem nick',
    },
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
  ranking: {
    title: 'Ranking',
    ordinal: (position) => `#${position}`,
    position: (position) => `You are #${position}`,
    scored: (score) => `You scored ${score} points.`,
    loading: 'Loading...',
    empty: 'No scores yet.',
    pickNick: 'Pick a nickname',
    join: 'Join the ranking',
    changeNick: 'Change nickname',
    save: 'Save',
    close: 'Close',
    nickSaved: (nick) => `Nickname saved: ${nick}. Play to join the list.`,
    problems: {
      offline: "Can't reach the ranking.",
      'not-started': "Can't reach the ranking. This run didn't count.",
      pending: "Can't reach the ranking. The game will resend this run.",
      'match-expired': "Each run is good for 30 min. This one didn't count.",
      'nick-lost': "The ranking couldn't find your nickname. Pick one again.",
      rejected: "The server didn't accept this run.",
      'nick-invalid': 'Use 3 to 12 letters and numbers.',
      'nick-blocked': 'Pick another nickname.',
      'nick-taken': 'That nickname is taken.',
    },
    shortProblems: {
      'not-started': 'not counted',
      pending: 'will resend',
      'match-expired': 'not counted',
      rejected: 'not counted',
      'nick-lost': 'no nickname',
    },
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
