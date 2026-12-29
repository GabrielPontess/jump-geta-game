import { describe, expect, it } from 'vitest';
import { CUT_POINTS, GEMS, KATANA, OBSTACLES, POINTS_PER_SECOND } from '../src/config';
import { TEXTS, type GuideIcon, type GuideRow, type Language } from '../src/texts';

const LANGUAGES: Language[] = ['pt', 'en'];

function rows(language: Language, isTouch = false): GuideRow[] {
  return TEXTS[language].guide.sections(isTouch).flatMap((section) => section.rows);
}

function row(language: Language, icon: GuideIcon): GuideRow {
  const found = rows(language).find((candidate) => candidate.icon === icon);
  if (!found) throw new Error(`${icon} não está no "Como jogar".`);
  return found;
}

describe.each(LANGUAGES)('como jogar (%s)', (language) => {
  it('explica a katana, as gemas e todos os obstáculos, uma vez cada', () => {
    // A flecha é explicada junto com a arqueira.
    const kinds = Object.keys(OBSTACLES).filter((kind) => kind !== 'arrow');
    const icons = rows(language).flatMap(({ icon }) => icon ?? []);
    expect(icons.sort()).toEqual(['katana', ...Object.keys(GEMS.kinds), ...kinds].sort());
  });

  it('usa os números do jogo', () => {
    expect(row(language, 'katana').action).toContain(`${KATANA.recharge} s`);
    expect(row(language, 'common').action).toContain(String(GEMS.kinds.common.points));
    expect(row(language, 'gold').action).toContain(String(GEMS.kinds.gold.points));
    const intros = TEXTS[language].guide.sections(false).map(({ intro }) => intro ?? '');
    expect(intros.join(' ')).toContain(` ${POINTS_PER_SECOND} `);
    for (const { icon, text } of rows(language)) {
      if (!icon || !(icon in OBSTACLES)) continue;
      const { unlockAt, unlockScore } = OBSTACLES[icon as keyof typeof OBSTACLES];
      if (unlockAt > 0) expect(text).toContain(`${unlockAt} s`);
      if (unlockScore > 0) expect(text).toContain(`${unlockScore} `);
    }
  });

  it('diz quanto vale cortar, e que o corte deixa sem proteção', () => {
    const cuts = rows(language).filter(({ name }) => /^(Cortar|Cutting) /.test(name));
    expect(cuts.map(({ action }) => action?.match(/\d+/)?.[0])).toEqual([
      String(CUT_POINTS.obstacle),
      String(CUT_POINTS.enemy),
    ]);
    const { text } = row(language, 'katana');
    expect(text).not.toMatch(/não dá pontos|gives no points/);
    expect(text).toMatch(/sem proteção|no protection/);
  });

  it('só manda ficar no chão na águia e no Samurai da Lua, e o pulo duplo na pilha de 3', () => {
    const { action: stay } = row(language, 'eagle');
    const { action: double } = row(language, 'stack3');
    const { action: jump } = row(language, 'crate');
    expect(new Set([stay, double, jump]).size).toBe(3);
    const withAction = (action: string | undefined) =>
      rows(language)
        .filter((candidate) => candidate.action === action)
        .map(({ icon }) => icon);
    expect(withAction(stay)).toEqual(['eagle', 'moonSamurai']);
    expect(withAction(double)).toEqual(['stack3']);
    expect(withAction(jump)).toHaveLength(9);
  });

  it('no toque, não fala de teclas', () => {
    const controls = (isTouch: boolean) =>
      JSON.stringify(TEXTS[language].guide.sections(isTouch)[0]);
    expect(controls(false)).toMatch(/Esc/);
    expect(controls(true)).not.toMatch(/Esc|Espaço|Space|clique|click/);
  });
});
