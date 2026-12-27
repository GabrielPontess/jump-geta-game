import { describe, expect, it } from 'vitest';
import { DEFEAT } from '../src/engine/jingle';

describe('DEFEAT', () => {
  it('melodia e baixo terminam juntos em cada frase', () => {
    const beats = (notes: readonly (readonly [number, number?])[]) =>
      notes.reduce((sum, [length]) => sum + length, 0);
    for (const { lead, bass } of DEFEAT.phrases) expect(beats(lead)).toBe(beats(bass));
  });
});
