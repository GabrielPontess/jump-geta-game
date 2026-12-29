import { describe, expect, it } from 'vitest';
import { CUT_POINTS, GEMS, KATANA, OBSTACLES } from '../src/config';
import { TEXTS, type Language } from '../src/texts';

const LANGUAGES: Language[] = ['pt', 'en'];

describe.each(LANGUAGES)('dicas do carregamento (%s)', (language) => {
  const tips = (isTouch: boolean) => TEXTS[language].loading.tips(isTouch);

  it('não se repetem e são curtas', () => {
    for (const list of [tips(false), tips(true)]) {
      expect(list.length).toBeGreaterThan(5);
      expect(new Set(list).size).toBe(list.length);
      // Em celular pequeno, cabem quatro linhas de 28 letras, com o "Dica:".
      for (const tip of list) expect(tip.length).toBeLessThanOrEqual(90);
    }
  });

  it('usam os números do jogo', () => {
    const all = tips(false).join(' ');
    expect(all).toContain(`${KATANA.recharge} s`);
    expect(all).toContain(`${GEMS.kinds.gold.points} `);
    expect(all).toContain(`${CUT_POINTS.enemy} `);
    expect(all).toContain(`${OBSTACLES.ghost.unlockScore} `);
  });

  it('no toque, não falam de teclas', () => {
    const keys = /\b(P|M|Esc|Espaço|Space)\b/;
    expect(tips(false).join(' ')).toMatch(keys);
    expect(tips(true).join(' ')).not.toMatch(keys);
  });
});
