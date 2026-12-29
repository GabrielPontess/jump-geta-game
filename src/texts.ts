import { CUT_POINTS, GEMS, KATANA, OBSTACLES, POINTS_PER_SECOND } from './config';
import type { GemKind } from './core/gems';
import type { ObstacleKind } from './core/obstacles';
import type { Step } from './engine/loader';
import type { MatchProblem, NickProblem } from './engine/ranking';

/** Idiomas do jogo. As falas de cada um ficam em `src/voices`. */
export type Language = 'pt' | 'en';

/** O que o "Como jogar" desenha. A flecha aparece só no texto da arqueira. */
export type GuideIcon = 'katana' | GemKind | Exclude<ObstacleKind, 'arrow'>;

export interface GuideRow {
  readonly icon?: GuideIcon;
  readonly name: string;
  /** O que fazer ou quanto vale, em destaque. */
  readonly action?: string;
  readonly text: string;
}

export interface GuideSection {
  readonly title: string;
  readonly intro?: string;
  readonly rows: readonly GuideRow[];
}

/** Tudo o que a pessoa lê, no placar, nos botões e no leitor de tela. */
export interface Texts {
  /** Código do idioma da página. */
  readonly locale: string;
  readonly language: string;
  readonly canvas: string;
  /** Para onde o número da versão leva. */
  readonly changes: string;
  readonly score: string;
  readonly best: string;
  readonly points: (score: number) => string;
  readonly gems: (count: number) => string;
  readonly newBest: string;
  /** Vai embaixo da logo. */
  readonly ready: (isTouch: boolean) => string;
  readonly pause: {
    readonly title: string;
    readonly resume: string;
    readonly restart: string;
    /** Volta para a tela de início. */
    readonly quit: string;
  };
  readonly gameOver: string;
  readonly playAgain: string;
  readonly sound: { readonly on: string; readonly off: string };
  readonly fullscreen: { readonly enter: string; readonly exit: string };
  readonly install: {
    readonly title: string;
    readonly steps: string;
    readonly warning: string;
    readonly close: string;
  };
  readonly update: { readonly button: string; readonly available: string };
  readonly share: {
    readonly button: string;
    readonly saved: string;
    readonly message: (score: number) => string;
  };
  readonly guide: {
    readonly title: string;
    readonly close: string;
    readonly sections: (isTouch: boolean) => readonly GuideSection[];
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
    /** O que vem antes de cada dica. */
    readonly tip: string;
    readonly tips: (isTouch: boolean) => readonly string[];
    readonly retry: string;
    readonly skip: string;
    readonly skipMusic: string;
  };
  /** Avisos que só o leitor de tela lê. */
  readonly status: {
    readonly started: string;
    readonly resumed: string;
    readonly paused: string;
    readonly quit: string;
    readonly slashed: string;
    readonly charged: string;
    readonly died: (score: number, best: number) => string;
  };
}

const pt: Texts = {
  locale: 'pt-BR',
  language: 'Idioma',
  canvas: 'Jump Geta: pule os obstáculos e os inimigos, e fique no chão quando a águia passar',
  changes: 'ver o que mudou',
  score: 'Pontos',
  best: 'Recorde',
  points: (score) => `${score} pontos`,
  gems: (count) => `${count} ${count === 1 ? 'gema' : 'gemas'}`,
  newBest: 'Novo recorde!',
  ready: (isTouch) => (isTouch ? 'Toque para começar' : 'Espaço ou toque para começar'),
  pause: { title: 'Pausa', resume: 'Continuar', restart: 'Reiniciar', quit: 'Menu' },
  gameOver: 'Fim de jogo',
  playAgain: 'Jogar de novo',
  sound: { on: 'Som: ligado', off: 'Som: desligado' },
  fullscreen: { enter: 'Tela cheia', exit: 'Sair da tela cheia' },
  install: {
    title: 'Instalar',
    steps: 'No menu Compartilhar do navegador, toque em "Adicionar à Tela de Início".',
    warning: 'O app começa do zero: seu nick e seu recorde ficam neste navegador.',
    close: 'Fechar',
  },
  update: { button: 'Atualizar', available: 'Versão nova disponível.' },
  share: {
    button: 'Compartilhar',
    saved: 'Imagem salva',
    message: (score) => `Fiz ${score} pontos no Jump Geta. Consegue passar?`,
  },
  guide: {
    title: 'Como jogar',
    close: 'Fechar',
    sections: (isTouch) => [
      {
        title: 'Comandos',
        rows: isTouch
          ? [
              { name: 'Pular', text: 'Toque na tela.' },
              { name: 'Pulo duplo', text: 'Toque de novo no ar.' },
              { name: 'Pausar', text: 'Saia do jogo, e ele pausa sozinho.' },
              { name: 'Ver mais longe', text: 'Deite o aparelho.' },
            ]
          : [
              { name: 'Pular', text: 'Espaço, seta para cima, clique ou toque.' },
              { name: 'Pulo duplo', text: 'Aperte de novo no ar.' },
              { name: 'Pausar', text: 'P ou Esc. Trocar de janela também pausa.' },
              { name: 'Som', text: 'M liga e desliga.' },
            ],
      },
      {
        title: 'Katana',
        rows: [
          {
            icon: 'katana',
            name: 'Corte automático',
            action: `Recarrega em ${KATANA.recharge} s`,
            text: 'Carregada, ela corta sozinha a batida que encerraria a partida. Dá para bater de propósito e ganhar pontos, mas até recarregar você fica sem proteção. A carga aparece embaixo do recorde.',
          },
        ],
      },
      {
        title: 'Pontos',
        intro: `Cada segundo vale ${POINTS_PER_SECOND} pontos. A corrida acelera com o tempo.`,
        rows: [
          {
            icon: 'common',
            name: 'Gema roxa',
            action: `${GEMS.kinds.common.points} pontos`,
            text: 'Vem em trio, no caminho do pulo simples.',
          },
          {
            icon: 'gold',
            name: 'Gema dourada',
            action: `${GEMS.kinds.gold.points} pontos`,
            text: 'Só o pulo duplo alcança.',
          },
          {
            name: 'Cortar um obstáculo',
            action: `${CUT_POINTS.obstacle} pontos`,
            text: 'Caixa, pilhas e espinhos.',
          },
          {
            name: 'Cortar um bicho ou inimigo',
            action: `${CUT_POINTS.enemy} pontos`,
            text: 'Gambá, águia e todos os da lista de inimigos.',
          },
        ],
      },
      {
        title: 'Obstáculos',
        rows: [
          { icon: 'crate', name: 'Caixa', action: 'Pulo simples', text: 'Pode ter gemas em cima.' },
          {
            icon: 'spikes',
            name: 'Espinhos',
            action: 'Pulo simples',
            text: 'Também podem ter gemas em cima.',
          },
          {
            icon: 'opossum',
            name: 'Gambá',
            action: 'Pulo simples',
            text: 'Corre na sua direção.',
          },
          {
            icon: 'stack2',
            name: 'Pilha de 2',
            action: 'Pulo simples',
            text: `Aparece depois de ${OBSTACLES.stack2.unlockAt} s. É quase da altura do pulo.`,
          },
          {
            icon: 'eagle',
            name: 'Águia',
            action: 'Fique no chão',
            text: `Aparece depois de ${OBSTACLES.eagle.unlockAt} s. Voa na altura do pulo.`,
          },
          {
            icon: 'stack3',
            name: 'Pilha de 3',
            action: 'Pulo duplo',
            text: `Aparece depois de ${OBSTACLES.stack3.unlockAt} s.`,
          },
        ],
      },
      {
        title: 'Inimigos',
        intro:
          'Cada um estreia quando você chega aos pontos dele. Depois, pode voltar a qualquer hora.',
        rows: [
          {
            icon: 'ghost',
            name: 'Fantasma',
            action: 'Pulo simples',
            text: `${OBSTACLES.ghost.unlockScore} pontos. Paira rente ao chão.`,
          },
          {
            icon: 'samurai',
            name: 'Samurai velho',
            action: 'Pulo simples',
            text: `${OBSTACLES.samurai.unlockScore} pontos. Vem correndo e golpeia de perto.`,
          },
          {
            icon: 'archer',
            name: 'Arqueira',
            action: 'Pulo simples',
            text: `${OBSTACLES.archer.unlockScore} pontos. Atira uma flecha. O mesmo pulo passa pelas duas.`,
          },
          {
            icon: 'ronin',
            name: 'Ronin',
            action: 'Pulo simples',
            text: `${OBSTACLES.ronin.unlockScore} pontos. Espera parado e varre o chão com a katana.`,
          },
          {
            icon: 'moonSamurai',
            name: 'Samurai da Lua',
            action: 'Fique no chão',
            text: `${OBSTACLES.moonSamurai.unlockScore} pontos. Corre e salta por cima de você.`,
          },
          {
            icon: 'werewolf',
            name: 'Lobisomem',
            action: 'Pulo simples',
            text: `${OBSTACLES.werewolf.unlockScore} pontos. Vem em disparada.`,
          },
        ],
      },
    ],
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
      'match-expired': 'Cada partida vale por 10 h. Esta não pontuou.',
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
    tip: 'Dica',
    tips: (isTouch) => [
      `A katana corta sozinha a batida que encerraria a partida. Recarrega em ${KATANA.recharge} s.`,
      `A gema dourada vale ${GEMS.kinds.gold.points} pontos, mas só o pulo duplo alcança.`,
      'Águia à vista? Fique no chão: ela voa na altura do pulo.',
      `Com a katana carregada, bata em um inimigo de propósito: vale ${CUT_POINTS.enemy} pontos.`,
      'A pilha de 3 caixas só passa com o pulo duplo.',
      'O Samurai da Lua salta por cima de quem fica no chão.',
      'A arqueira atira de longe. O mesmo pulo passa pela flecha e por ela.',
      `O fantasma é o primeiro inimigo. Ele estreia com ${OBSTACLES.ghost.unlockScore} pontos.`,
      'Apertou o pulo um instante antes de pousar? Ele vale do mesmo jeito.',
      'Aqui os gambás são mansos. Na corrida, pule.',
      isTouch
        ? 'Deite o aparelho para ver os obstáculos de mais longe.'
        : 'P pausa a partida, e M liga e desliga o som.',
    ],
    retry: 'Tentar de novo',
    skip: 'Jogar assim mesmo',
    skipMusic: 'Jogar sem esperar a música',
  },
  status: {
    started: 'Partida iniciada.',
    resumed: 'Partida retomada.',
    paused: 'Jogo pausado.',
    quit: 'De volta à tela de início.',
    slashed: 'Ceci cortou o obstáculo. A katana está recarregando.',
    charged: 'Katana carregada.',
    died: (score, best) => `Fim de jogo. ${score} pontos. Recorde: ${best}.`,
  },
};

const en: Texts = {
  locale: 'en-US',
  language: 'Language',
  canvas:
    'Jump Geta: jump over the obstacles and enemies, and stay on the ground when the eagle flies by',
  changes: 'see what changed',
  score: 'Score',
  best: 'Best',
  points: (score) => `${score} points`,
  gems: (count) => `${count} ${count === 1 ? 'gem' : 'gems'}`,
  newBest: 'New record!',
  ready: (isTouch) => (isTouch ? 'Tap to start' : 'Space or tap to start'),
  pause: { title: 'Paused', resume: 'Resume', restart: 'Restart', quit: 'Menu' },
  gameOver: 'Game over',
  playAgain: 'Play again',
  sound: { on: 'Sound: on', off: 'Sound: off' },
  fullscreen: { enter: 'Full screen', exit: 'Exit full screen' },
  install: {
    title: 'Install',
    steps: 'In the browser Share menu, tap "Add to Home Screen".',
    warning: 'The app starts fresh: your nickname and best score stay in this browser.',
    close: 'Close',
  },
  update: { button: 'Update', available: 'New version available.' },
  share: {
    button: 'Share',
    saved: 'Image saved',
    message: (score) => `I scored ${score} points in Jump Geta. Can you beat me?`,
  },
  guide: {
    title: 'How to play',
    close: 'Close',
    sections: (isTouch) => [
      {
        title: 'Controls',
        rows: isTouch
          ? [
              { name: 'Jump', text: 'Tap the screen.' },
              { name: 'Double jump', text: 'Tap again in the air.' },
              { name: 'Pause', text: 'Leave the game and it pauses by itself.' },
              { name: 'See further ahead', text: 'Turn the device sideways.' },
            ]
          : [
              { name: 'Jump', text: 'Space, up arrow, click or tap.' },
              { name: 'Double jump', text: 'Press again in the air.' },
              { name: 'Pause', text: 'P or Esc. Switching windows also pauses.' },
              { name: 'Sound', text: 'M turns it on and off.' },
            ],
      },
      {
        title: 'Katana',
        rows: [
          {
            icon: 'katana',
            name: 'Automatic cut',
            action: `Recharges in ${KATANA.recharge} s`,
            text: 'When charged, it cuts by itself the hit that would end the run. You can hit things on purpose to score, but you have no protection until it recharges. The charge shows below your best score.',
          },
        ],
      },
      {
        title: 'Score',
        intro: `Each second is worth ${POINTS_PER_SECOND} points. The run speeds up over time.`,
        rows: [
          {
            icon: 'common',
            name: 'Purple gem',
            action: `${GEMS.kinds.common.points} points`,
            text: 'Comes in threes, along a single jump.',
          },
          {
            icon: 'gold',
            name: 'Golden gem',
            action: `${GEMS.kinds.gold.points} points`,
            text: 'Only a double jump reaches it.',
          },
          {
            name: 'Cutting an obstacle',
            action: `${CUT_POINTS.obstacle} points`,
            text: 'Crates, stacks and spikes.',
          },
          {
            name: 'Cutting an animal or enemy',
            action: `${CUT_POINTS.enemy} points`,
            text: 'Opossum, eagle and everyone on the enemy list.',
          },
        ],
      },
      {
        title: 'Obstacles',
        rows: [
          { icon: 'crate', name: 'Crate', action: 'Single jump', text: 'May have gems above it.' },
          {
            icon: 'spikes',
            name: 'Spikes',
            action: 'Single jump',
            text: 'May also have gems above them.',
          },
          { icon: 'opossum', name: 'Opossum', action: 'Single jump', text: 'Runs towards you.' },
          {
            icon: 'stack2',
            name: 'Stack of 2',
            action: 'Single jump',
            text: `Shows up after ${OBSTACLES.stack2.unlockAt} s. Almost as high as the jump.`,
          },
          {
            icon: 'eagle',
            name: 'Eagle',
            action: 'Stay on the ground',
            text: `Shows up after ${OBSTACLES.eagle.unlockAt} s. Flies at jump height.`,
          },
          {
            icon: 'stack3',
            name: 'Stack of 3',
            action: 'Double jump',
            text: `Shows up after ${OBSTACLES.stack3.unlockAt} s.`,
          },
        ],
      },
      {
        title: 'Enemies',
        intro:
          'Each one debuts when you reach its score. After that, it can come back at any time.',
        rows: [
          {
            icon: 'ghost',
            name: 'Ghost',
            action: 'Single jump',
            text: `${OBSTACLES.ghost.unlockScore} points. Hovers close to the ground.`,
          },
          {
            icon: 'samurai',
            name: 'Old samurai',
            action: 'Single jump',
            text: `${OBSTACLES.samurai.unlockScore} points. Comes running and strikes up close.`,
          },
          {
            icon: 'archer',
            name: 'Archer',
            action: 'Single jump',
            text: `${OBSTACLES.archer.unlockScore} points. Shoots an arrow. The same jump clears both.`,
          },
          {
            icon: 'ronin',
            name: 'Ronin',
            action: 'Single jump',
            text: `${OBSTACLES.ronin.unlockScore} points. Stands still and sweeps the ground with the katana.`,
          },
          {
            icon: 'moonSamurai',
            name: 'Moon Samurai',
            action: 'Stay on the ground',
            text: `${OBSTACLES.moonSamurai.unlockScore} points. Runs and leaps over you.`,
          },
          {
            icon: 'werewolf',
            name: 'Werewolf',
            action: 'Single jump',
            text: `${OBSTACLES.werewolf.unlockScore} points. Comes at full speed.`,
          },
        ],
      },
    ],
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
      'match-expired': "Each run is good for 10 h. This one didn't count.",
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
    tip: 'Tip',
    tips: (isTouch) => [
      `The katana cuts by itself the hit that would end the run. It recharges in ${KATANA.recharge} s.`,
      `The golden gem is worth ${GEMS.kinds.gold.points} points, but only a double jump reaches it.`,
      'Eagle ahead? Stay on the ground: it flies at jump height.',
      `With the katana charged, hit an enemy on purpose: it's worth ${CUT_POINTS.enemy} points.`,
      'Only a double jump clears the stack of 3 crates.',
      'The Moon Samurai leaps over whoever stays on the ground.',
      'The archer shoots from afar. The same jump clears both her and the arrow.',
      `The ghost is the first enemy. It debuts at ${OBSTACLES.ghost.unlockScore} points.`,
      'Pressed jump just before landing? It still counts.',
      'The opossums are tame here. During the run, jump.',
      isTouch
        ? 'Turn the device sideways to see obstacles from further away.'
        : 'P pauses the run, and M turns the sound on and off.',
    ],
    retry: 'Try again',
    skip: 'Play anyway',
    skipMusic: 'Play without the music',
  },
  status: {
    started: 'Game started.',
    resumed: 'Game resumed.',
    paused: 'Game paused.',
    quit: 'Back to the start screen.',
    slashed: 'Ceci cut the obstacle. The katana is recharging.',
    charged: 'Katana charged.',
    died: (score, best) => `Game over. ${score} points. Best: ${best}.`,
  },
};

export const TEXTS: Readonly<Record<Language, Texts>> = { pt, en };
