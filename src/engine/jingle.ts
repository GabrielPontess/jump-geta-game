/** Quantos tempos a nota ocupa e a altura dela, em semitons MIDI. Sem altura, é pausa. */
type Note = readonly [beats: number, pitch?: number];

interface Phrase {
  /** Duração de um tempo, em segundos. */
  readonly beat: number;
  readonly lead: readonly Note[];
  readonly bass: readonly Note[];
}

interface Jingle {
  readonly phrases: readonly Phrase[];
  /** Última nota, junto com o tambor. */
  readonly ending: { readonly length: number; readonly lead: number; readonly bass: number };
}

/**
 * Música da derrota, na escala japonesa in. A segunda frase repete o desenho da primeira, mais
 * grave e mais devagar, como quem perde a força.
 */
export const DEFEAT: Jingle = {
  phrases: [
    {
      beat: 0.105,
      lead: [
        [1, 81],
        [1, 82],
        [2, 81],
        [1, 77],
        [3, 76],
      ],
      bass: [
        [4, 45],
        [4, 45],
      ],
    },
    {
      beat: 0.125,
      lead: [
        [1, 74],
        [1, 76],
        [2, 74],
        [1, 70],
        [3, 69],
      ],
      bass: [
        [5, 46],
        [3, 45],
      ],
    },
  ],
  ending: { length: 0.5, lead: 57, bass: 33 },
};

/** Ceci cai no chão neste tempo depois da batida, em segundos. */
const LANDING = 0.42;
/**
 * A geta solta quica sozinha no fim, cada vez mais rápido e mais baixo. Em segundos, a contar do
 * início da última nota.
 */
const BOUNCES = [0.55, 0.78, 0.96, 1.09, 1.18, 1.24, 1.28] as const;

const VOLUME = {
  fall: 0.09,
  lead: 0.17,
  echo: 0.3,
  bass: 0.3,
  landing: 0.35,
  drum: 0.55,
  geta: 0.32,
} as const;
const ECHO_DELAY = 0.16;
/** Notas a partir desta duração, em segundos, tremem no fim. */
const LONG_NOTE = 0.3;

const frequency = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

/**
 * Agenda a queda em `start` e a música em `melodyAt`, nos segundos do contexto. Para calar tudo,
 * basta baixar `output`.
 */
export function playJingle(
  context: BaseAudioContext,
  output: AudioNode,
  start: number,
  melodyAt: number,
): void {
  playFall(context, output, start);
  playDrum(context, output, start + LANDING, VOLUME.landing);

  const lead = withEcho(context, output);
  let time = melodyAt;
  for (const { beat, lead: melody, bass } of DEFEAT.phrases) {
    playNotes(melody, beat, time, (pitch, at, length) => {
      playTone(context, lead, 'square', VOLUME.lead, pitch, at, length);
    });
    playNotes(bass, beat, time, (pitch, at, length) => {
      playTone(context, output, 'triangle', VOLUME.bass, pitch, at, length);
    });
    time += beat * melody.reduce((beats, [length]) => beats + length, 0);
  }

  const { ending } = DEFEAT;
  playTone(context, lead, 'square', VOLUME.lead, ending.lead, time, ending.length);
  playTone(context, output, 'triangle', VOLUME.bass, ending.bass, time, ending.length);
  playDrum(context, output, time, VOLUME.drum);
  BOUNCES.forEach((after, i) => {
    playGeta(context, output, time + after, i);
  });
}

function playNotes(
  notes: readonly Note[],
  beat: number,
  start: number,
  play: (pitch: number, at: number, length: number) => void,
): void {
  let at = start;
  for (const [beats, pitch] of notes) {
    if (pitch !== undefined) play(pitch, at, beats * beat);
    at += beats * beat;
  }
}

/** Repete o som uma vez, mais baixo, como os jogos antigos faziam para encher a melodia. */
function withEcho(context: BaseAudioContext, output: AudioNode): AudioNode {
  const input = context.createGain();
  const delay = context.createDelay();
  const volume = context.createGain();
  delay.delayTime.value = ECHO_DELAY;
  volume.gain.value = VOLUME.echo;
  input.connect(output);
  input.connect(delay).connect(volume).connect(output);
  return input;
}

function playTone(
  context: BaseAudioContext,
  output: AudioNode,
  wave: OscillatorType,
  loudness: number,
  pitch: number,
  start: number,
  length: number,
): void {
  const end = start + length;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.value = frequency(pitch);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(loudness, start + 0.005);
  volume.gain.linearRampToValueAtTime(loudness * 0.6, end - 0.03);
  volume.gain.linearRampToValueAtTime(0, end);
  oscillator.connect(volume).connect(output);
  oscillator.start(start);
  oscillator.stop(end);
  if (length < LONG_NOTE) return;

  const tremble = context.createOscillator();
  const depth = context.createGain();
  tremble.frequency.value = 6.5;
  depth.gain.setValueAtTime(0, start);
  depth.gain.linearRampToValueAtTime(25, end);
  tremble.connect(depth).connect(oscillator.detune);
  tremble.start(start);
  tremble.stop(end);
}

/** Apito que despenca enquanto Ceci cai. */
function playFall(context: BaseAudioContext, output: AudioNode, start: number): void {
  const end = start + LANDING;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(950, start);
  oscillator.frequency.exponentialRampToValueAtTime(130, end);
  volume.gain.setValueAtTime(VOLUME.fall, start);
  volume.gain.linearRampToValueAtTime(0, end);
  oscillator.connect(volume).connect(output);
  oscillator.start(start);
  oscillator.stop(end);
}

/** Tambor taiko: um grave que afunda rápido. */
function playDrum(
  context: BaseAudioContext,
  output: AudioNode,
  start: number,
  loudness: number,
): void {
  const end = start + 0.45;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.frequency.setValueAtTime(170, start);
  oscillator.frequency.exponentialRampToValueAtTime(55, start + 0.12);
  volume.gain.setValueAtTime(loudness, start);
  volume.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(volume).connect(output);
  oscillator.start(start);
  oscillator.stop(end);
}

/** Madeira na pedra: dois tons secos que não combinam entre si. */
function playGeta(context: BaseAudioContext, output: AudioNode, start: number, hit: number): void {
  const end = start + 0.06;
  // Os dois dentes da sola batem alternados.
  const base = hit % 2 === 0 ? 880 : 1040;
  const volume = context.createGain();
  volume.gain.setValueAtTime(VOLUME.geta * 0.78 ** hit, start);
  volume.gain.exponentialRampToValueAtTime(0.001, end);
  volume.connect(output);
  for (const tone of [base, base * 1.58]) {
    const oscillator = context.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.value = tone;
    oscillator.connect(volume);
    oscillator.start(start);
    oscillator.stop(end);
  }
}
