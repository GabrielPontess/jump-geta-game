/** Idiomas das falas. Cada um é uma pasta em `src/voices`. */
export type Language = 'pt' | 'en';

/** Eventos do jogo em que Ceci fala. */
export type VoiceCue =
  | 'jumped'
  | 'doubleJumped'
  | 'started'
  | 'resumed'
  | 'slashed'
  | 'charged'
  | 'goldCollected'
  | 'recordBeaten'
  | 'died';

/** Só entram os arquivos que existem: sem falas geradas, o jogo roda igual. */
const FILES = import.meta.glob<string>('../voices/**/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

/**
 * Agrupa os endereços por idioma e evento, como `pt/died`. Os sons de pulo servem para os dois
 * idiomas, ficam fora das pastas e levam só o evento, como `jumped`.
 */
export function groupByCue(files: Record<string, string>): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const [path, url] of Object.entries(files)) {
    const cue = /voices\/(.+)-\d+\.mp3$/.exec(path)?.[1];
    if (cue) groups.set(cue, [...(groups.get(cue) ?? []), url]);
  }
  return groups;
}

export const VOICE_URLS = groupByCue(FILES);

/** Posição da primeira amostra audível: os áudios gerados começam com um pouco de silêncio. */
export function firstSound(samples: Float32Array, threshold = 0.03): number {
  const first = samples.findIndex((sample) => Math.abs(sample) > threshold);
  return Math.max(0, first);
}

/** Sorteia uma fala sem repetir a anterior, a não ser que só exista uma. */
export function pickLine(
  count: number,
  previous: number | undefined,
  random = Math.random,
): number {
  if (previous === undefined || count < 2) return Math.floor(random() * count);
  const pick = Math.floor(random() * (count - 1));
  return pick < previous ? pick : pick + 1;
}
