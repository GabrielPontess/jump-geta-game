import { GAIN } from '../config';

/** Pontos que acabaram de ser ganhos e sobem na tela. */
export interface Gain {
  readonly points: number;
  /** Meio do texto. Fica parado na tela, sem andar com o chão. */
  readonly x: number;
  /** Altura da base do texto em relação ao chão. */
  readonly altitude: number;
  /** Segundos desde que apareceu. */
  readonly elapsed: number;
}

/**
 * Acrescenta um valor. Se houver outro perto, ele nasce logo abaixo. Como todos sobem na mesma
 * velocidade, a distância continua igual até o fim.
 */
export function addGain(gains: readonly Gain[], gain: Omit<Gain, 'elapsed'>): readonly Gain[] {
  let { altitude } = gain;
  for (const other of [...gains].sort((a, b) => b.altitude - a.altitude)) {
    if (Math.abs(other.altitude - altitude) < GAIN.spacing) {
      altitude = other.altitude - GAIN.spacing;
    }
  }
  return [...gains, { ...gain, altitude, elapsed: 0 }];
}

/** Faz os valores subirem e tira os que já ficaram tempo bastante. */
export function ageGains(gains: readonly Gain[], dt: number): readonly Gain[] {
  return gains
    .map((gain) => ({
      ...gain,
      altitude: gain.altitude + GAIN.rise * dt,
      elapsed: gain.elapsed + dt,
    }))
    .filter(({ elapsed }) => elapsed < GAIN.duration);
}
