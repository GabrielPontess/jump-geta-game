// Gera as imagens do jogo a partir dos originais em assets-source.
// Tudo sai no tamanho real do desenho: 1 pixel da imagem = 1 pixel de arte.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const pack = (name) => path(`../assets-source/sunny-land/${name}.png`);
const output = (name) => path(`../public/assets/images/${name}.png`);
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

/** Junta imagens de mesmo tamanho, lado a lado ou uma abaixo da outra. */
async function join(tiles, direction, name) {
  const { width, height } = await sharp(tiles[0]).metadata();
  const across = direction === 'row';
  await sharp({
    create: {
      width: across ? width * tiles.length : width,
      height: across ? height : height * tiles.length,
      channels: 4,
      background: TRANSPARENT,
    },
  })
    .composite(
      tiles.map((input, i) => ({
        input,
        left: across ? i * width : 0,
        top: across ? 0 : i * height,
      })),
    )
    .png()
    .toFile(output(name));
}

const crop = (file, left, top, width, height) =>
  sharp(file).extract({ left, top, width, height }).png().toBuffer();

/** Os quadros de Ceci ficam lado a lado, em células de 80x64. */
function ceciFrames(name, first, count) {
  const file = path(`../assets-source/ceci/${name}.png`);
  return Promise.all(
    Array.from({ length: count }, (_, i) => crop(file, (first + i) * 80, 0, 80, 64)),
  );
}

await mkdir(path('../public/assets/images'), { recursive: true });

const run = await ceciFrames('correr', 0, 12);
await join(run, 'column', 'ceci-run');
await join(await ceciFrames('correr-katana', 0, 12), 'column', 'ceci-run-katana');
// Só o giro no ar: o primeiro e o último quadro são agachados, no chão.
await join(await ceciFrames('pular', 1, 6), 'column', 'ceci-jump');
await join(await ceciFrames('perder', 0, 6), 'column', 'ceci-fall');
await join(await ceciFrames('cortar-chao', 1, 5), 'column', 'ceci-slash');
// Sem o quadro 3: nele, a katana volta de repente para trás.
await join(
  [...(await ceciFrames('cortar-ar', 1, 2)), ...(await ceciFrames('cortar-ar', 4, 1))],
  'column',
  'ceci-slash-air',
);
// Vazia, carregada e brilho.
await sharp(path('../assets-source/ceci/katana.png')).toFile(output('katana'));
await sharp(run[0])
  .extract({ left: 27, top: 20, width: 26, height: 26 })
  .resize(156, 156, { kernel: 'nearest' })
  .png()
  .toFile(output('icon'));

// Cenário do santuário: as camadas já vêm prontas, com a névoa.
for (const [source, name] of [
  ['ceu', 'sky'],
  ['ruinas', 'ruins'],
  ['cemiterio', 'graveyard'],
  ['torii', 'torii'],
  ['arvore', 'tree'],
  ['piso', 'ground'],
]) {
  await sharp(path(`../assets-source/santuario/${source}.png`)).toFile(output(name));
}

await sharp(pack('big-crate')).toFile(output('crate'));

await join(Array(3).fill(await sharp(pack('spikes')).png().toBuffer()), 'row', 'spikes');
await join(
  await Promise.all(Array.from({ length: 6 }, (_, i) => crop(pack('oposum'), i * 36, 0, 36, 28))),
  'column',
  'opossum',
);
await join(
  await Promise.all(
    Array.from({ length: 4 }, (_, i) =>
      sharp(pack(`eagle-attack-${i + 1}`))
        .png()
        .toBuffer(),
    ),
  ),
  'column',
  'eagle',
);
const gem = await Promise.all(
  Array.from({ length: 5 }, (_, i) =>
    sharp(pack(`gem-${i + 1}`))
      .png()
      .toBuffer(),
  ),
);
await join(gem, 'column', 'gem');
// A dourada é a mesma gema com o matiz girado de roxo para amarelo.
const gold = gem.map((frame) =>
  sharp(frame).modulate({ hue: 130, saturation: 1.6, brightness: 1.25 }).png().toBuffer(),
);
await join(await Promise.all(gold), 'column', 'gem-gold');

// O fantasma original olha para a direita.
const ghost = Array.from({ length: 4 }, async (_, i) => {
  const file = path(`../assets-source/cemiterio/ghost-${i + 1}.png`);
  return sharp(await crop(file, 1, 11, 35, 49))
    .flop()
    .png()
    .toBuffer();
});
await join(await Promise.all(ghost), 'column', 'ghost');

/**
 * Inimigos dos marcos de pontos, em células quadradas de `cell` pixels. `area` é o recorte, com a
 * base nos pés. `strips` são as animações, na ordem da folha: arquivo, quadros, linha e quanto o
 * recorte desce. Todos olham para a direita, então são espelhados.
 */
async function enemySheet(folder, name, cell, area, strips) {
  const [left, top, width, height] = area;
  const frames = strips.flatMap(([file, count, row = 0, down = 0]) =>
    Array.from({ length: count }, async (_, i) => {
      const source = path(`../assets-source/${folder}/${file}.png`);
      const frame = await crop(source, i * cell + left, row * cell + top + down, width, height);
      return sharp(frame).flop().png().toBuffer();
    }),
  );
  await join(await Promise.all(frames), 'column', name);
}

// prettier-ignore
await enemySheet('martial-hero', 'ronin', 200, [69, 53, 125, 69], [['Idle', 8], ['Attack2', 6]]);

// Arte própria: samurai velho, arqueira, Samurai da Lua e lobisomem.
// prettier-ignore
{
  await enemySheet('samurai-velho', 'samurai', 84, [0, 16, 84, 66], [['correr', 8], ['golpear', 7]]);
  await enemySheet('arqueira', 'archer', 84, [14, 24, 58, 58], [['parada', 6], ['atirar', 8]]);
  await enemySheet('samurai-da-lua', 'moon-samurai', 84, [0, 0, 84, 82], [['correr', 8], ['saltar', 6]]);
  await enemySheet('lobisomem', 'werewolf', 84, [4, 28, 71, 54], [['correr', 8], ['bote', 7]]);
}
await sharp(path('../assets-source/arqueira/flecha.png')).flop().toFile(output('arrow'));
