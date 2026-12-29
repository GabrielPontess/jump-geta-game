import { describe, expect, it } from 'vitest';
import { GAIN, STEP } from '../src/config';
import { addGain, ageGains, type Gain } from '../src/core/gains';

const at = (altitude: number, points = 5) => ({ points, x: 200, altitude });

/** Do mais alto ao mais baixo. */
function distances(gains: readonly Gain[]): number[] {
  const altitudes = gains.map(({ altitude }) => altitude).sort((a, b) => b - a);
  return altitudes.slice(1).map((altitude, i) => (altitudes[i] ?? 0) - altitude);
}

describe('pontos que sobem na tela', () => {
  it('nascem onde foram ganhos, sobem e somem', () => {
    let gains = addGain([], at(100, 50));
    expect(gains).toEqual([{ points: 50, x: 200, altitude: 100, elapsed: 0 }]);
    gains = ageGains(gains, GAIN.duration / 2);
    expect(gains[0]?.altitude).toBeCloseTo(100 + (GAIN.rise * GAIN.duration) / 2);
    expect(ageGains(gains, GAIN.duration / 2)).toEqual([]);
  });

  it('longe um do outro, cada um fica no seu lugar', () => {
    const gains = addGain(addGain([], at(100)), at(100 + GAIN.spacing));
    expect(gains.map(({ altitude }) => altitude)).toEqual([100, 100 + GAIN.spacing]);
  });

  it.each([
    ['no trio de gemas', [156, 176, 156]],
    ['no mesmo lugar', [100, 100, 100, 100]],
    ['com um espaço estreito entre dois', [100, 100 + 1.5 * GAIN.spacing, 100 + GAIN.spacing]],
  ])('nunca ficam um em cima do outro: %s', (_, altitudes) => {
    let gains: readonly Gain[] = [];
    for (const altitude of altitudes) {
      gains = addGain(gains, at(altitude));
      for (let i = 0; i < 7; i++) gains = ageGains(gains, STEP);
    }
    expect(gains).toHaveLength(altitudes.length);
    for (const distance of distances(gains)) {
      expect(distance).toBeGreaterThanOrEqual(GAIN.spacing - 1e-6);
    }
  });
});
