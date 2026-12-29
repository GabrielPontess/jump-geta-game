// Prepara as ilustrações: a da tela de carregamento, a capa da prévia do link e os ícones.
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const source = (name) => path(`../assets-source/arte/${name}.jpg`);
const output = (name) => path(`../public/assets/images/${name}`);

// Leve, porque aparece antes de todo o resto.
await sharp(source('carregamento')).webp({ quality: 72, effort: 6 }).toFile(output('loading.webp'));

// A capa tem o tamanho que as conversas e redes pedem, mas a arte é em pé. O recorte vai do logo
// aos ombros de Ceci, e o que falta de cada lado é a própria arte espelhada e desfocada, para as
// cores continuarem sem emenda.
const WIDTH = 1200;
const HEIGHT = 630;
/** Recorte da arte, sem a moldura. */
const CROP = { left: 62, top: 96, width: 1376, height: 960 };
/** Faixa, em pixels, em que o recorte some no fundo desfocado. */
const FADE = 90;
const BLUR = 28;

const width = Math.round((CROP.width * HEIGHT) / CROP.height);
const left = Math.floor((WIDTH - width) / 2);

const art = await sharp(source('capa')).extract(CROP).resize(width, HEIGHT).png().toBuffer();

const mirrored = await sharp(art)
  .extend({ left, right: WIDTH - width - left, extendWith: 'mirror' })
  .png()
  .toBuffer();
const background = await sharp(mirrored).blur(BLUR).png().toBuffer();

const fade = FADE / width;
const mask = Buffer.from(`
  <svg width="${width}" height="${HEIGHT}">
    <linearGradient id="fade">
      <stop offset="0" stop-opacity="0" />
      <stop offset="${fade}" stop-opacity="1" />
      <stop offset="${1 - fade}" stop-opacity="1" />
      <stop offset="1" stop-opacity="0" />
    </linearGradient>
    <rect width="100%" height="100%" fill="url(#fade)" />
  </svg>`);
const center = await sharp(art)
  .ensureAlpha()
  .composite([{ input: mask, blend: 'dest-in' }])
  .png()
  .toBuffer();

await sharp(background)
  .composite([{ input: center, left, top: 0 }])
  .jpeg({ quality: 85, mozjpeg: true })
  .toFile(output('cover.jpg'));

// Ícone da aba. Nesse tamanho a cena inteira vira um borrão, então fica só o rosto.
await sharp(source('icone'))
  .extract({ left: 300, top: 85, width: 520, height: 520 })
  .resize(96, 96)
  .png({ palette: true })
  .toFile(output('icon.png'));

// Ícones do app instalado. O arredondado do iPhone e do computador só pega o canto da cena.
for (const [name, size] of [
  ['icon-192', 192],
  ['icon-512', 512],
  ['icon-apple', 180],
]) {
  await sharp(source('icone'))
    .resize(size, size)
    .png({ palette: true })
    .toFile(output(`${name}.png`));
}

// O Android recorta em círculo ou gota. A cena encolhe, para a gema e a katana ficarem inteiras, e a
// borda é ela mesma espelhada.
const ICON = 512;
const MARGIN = 36;
const scene = await sharp(source('icone'))
  .resize(ICON - 2 * MARGIN)
  .png()
  .toBuffer();
await sharp(scene)
  .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, extendWith: 'mirror' })
  .png({ palette: true })
  .toFile(output('icon-maskable.png'));
