import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { GAME_URL } from '../src/config';

const read = (file: string): Buffer => readFileSync(new URL(`../${file}`, import.meta.url));

describe('prévia do link', () => {
  const html = read('index.html').toString('utf8');
  const meta = (name: string): string | undefined =>
    new RegExp(`<meta\\s+(?:property|name)="${name}"\\s+content="([^"]*)"`).exec(html)?.[1];

  it('tem título, descrição e o endereço do jogo', () => {
    expect(meta('og:title')).toBe('Jump Geta!');
    expect(meta('og:description')).toBeTruthy();
    expect(meta('og:url')).toBe(GAME_URL);
    expect(meta('twitter:card')).toBe('summary_large_image');
  });

  it('a imagem tem endereço completo, existe e tem o tamanho informado', async () => {
    // Quem monta a prévia não entende endereço relativo.
    const url = meta('og:image') ?? '';
    expect(url.startsWith(GAME_URL)).toBe(true);

    const image = read(`public/${url.slice(GAME_URL.length)}`);
    const { width, height } = await sharp(image).metadata();
    expect([width, height]).toEqual([1200, 630]);
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630']);
    // Imagem pesada pode ficar fora da prévia no WhatsApp.
    expect(image.length).toBeLessThan(300_000);
  });
});
