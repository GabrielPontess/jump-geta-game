import { describe, expect, it } from 'vitest';
import { firstSound, groupByCue, pickLine } from '../src/engine/voices';

describe('groupByCue', () => {
  it('junta as falas do mesmo evento', () => {
    const groups = groupByCue({
      '../voices/died-1.mp3': 'a',
      '../voices/died-2.mp3': 'b',
      '../voices/goldCollected-1.mp3': 'c',
    });
    expect(groups.get('died')).toEqual(['a', 'b']);
    expect(groups.get('goldCollected')).toEqual(['c']);
  });
});

describe('firstSound', () => {
  it('pula o silêncio do começo, também em amostras negativas', () => {
    expect(firstSound(new Float32Array([0, 0.01, -0.2, 0.5]))).toBe(2);
  });

  it('começa do zero quando tudo é silêncio', () => {
    expect(firstSound(new Float32Array(4))).toBe(0);
  });
});

describe('pickLine', () => {
  it('nunca repete a fala anterior e alcança todas as outras', () => {
    for (const previous of [0, 1, 2]) {
      const picks = [0, 0.49, 0.5, 0.99].map((value) => pickLine(3, previous, () => value));
      expect(new Set(picks)).toEqual(new Set([0, 1, 2].filter((line) => line !== previous)));
    }
  });

  it('repete quando só existe uma', () => {
    expect(pickLine(1, 0, () => 0.99)).toBe(0);
  });
});
