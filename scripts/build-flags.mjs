// Desenha as bandeiras da escolha de idioma, pixel a pixel.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const COLORS = {
  g: [0, 151, 57],
  y: [255, 213, 74],
  b: [31, 58, 147],
  w: [255, 255, 255],
  r: [200, 38, 58],
};

const FLAGS = {
  br: [
    'gggggggggggggggggggg',
    'gggggggggyyggggggggg',
    'ggggggggyyyygggggggg',
    'ggggggyyyyyyyygggggg',
    'gggggyyybbbbyyyggggg',
    'gggyyyybbbbbbyyyyggg',
    'ggyyyyywwwbbbyyyyygg',
    'gggyyyybbbwwwyyyyggg',
    'gggggyyybbbbyyyggggg',
    'ggggggyyyyyyyygggggg',
    'ggggggggyyyygggggggg',
    'gggggggggyyggggggggg',
    'gggggggggggggggggggg',
  ],
  us: [
    'bbbbbbbbbrrrrrrrrrrr',
    'bwbwbwbwbwwwwwwwwwww',
    'bbbbbbbbbrrrrrrrrrrr',
    'bwbwbwbwbwwwwwwwwwww',
    'bbbbbbbbbrrrrrrrrrrr',
    'bwbwbwbwbwwwwwwwwwww',
    'bbbbbbbbbrrrrrrrrrrr',
    'wwwwwwwwwwwwwwwwwwww',
    'rrrrrrrrrrrrrrrrrrrr',
    'wwwwwwwwwwwwwwwwwwww',
    'rrrrrrrrrrrrrrrrrrrr',
    'wwwwwwwwwwwwwwwwwwww',
    'rrrrrrrrrrrrrrrrrrrr',
  ],
};

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
await mkdir(path('../src/flags'), { recursive: true });

for (const [name, rows] of Object.entries(FLAGS)) {
  const pixels = Uint8Array.from([...rows.join('')].flatMap((color) => COLORS[color]));
  await sharp(pixels, { raw: { width: rows[0].length, height: rows.length, channels: 3 } })
    .png()
    .toFile(path(`../src/flags/${name}.png`));
}
