import type { Asset } from './loader';

export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}assets/${path}`;
}

const IMAGES = {
  sky: 'sky.png',
  ruins: 'ruins.png',
  graveyard: 'graveyard.png',
  torii: 'torii.png',
  tree: 'tree.png',
  ground: 'ground.png',
  crate: 'crate.png',
  spikes: 'spikes.png',
  opossum: 'opossum.png',
  eagle: 'eagle.png',
  ghost: 'ghost.png',
  samurai: 'samurai.png',
  archer: 'archer.png',
  arrow: 'arrow.png',
  ronin: 'ronin.png',
  moonSamurai: 'moon-samurai.png',
  werewolf: 'werewolf.png',
  gem: 'gem.png',
  gemGold: 'gem-gold.png',
  run: 'ceci-run.png',
  runKatana: 'ceci-run-katana.png',
  jump: 'ceci-jump.png',
  fall: 'ceci-fall.png',
  slash: 'ceci-slash.png',
  slashAir: 'ceci-slash-air.png',
  katana: 'katana.png',
  logo: 'logo.png',
} as const;

export type Images = Record<keyof typeof IMAGES, HTMLImageElement>;

/** Tamanho médio de um sprite, em bytes. */
const IMAGE_SIZE = 5_000;

/** Cada imagem entra em `images` quando fica pronta para desenhar. */
export function imageAssets(images: Partial<Images>): Asset[] {
  return (Object.keys(IMAGES) as (keyof Images)[]).map((name) => ({
    group: 'sprites',
    url: assetUrl(`images/${IMAGES[name]}`),
    size: IMAGE_SIZE,
    prepare: async (data) => {
      const image = new Image();
      const url = URL.createObjectURL(data);
      try {
        image.src = url;
        await image.decode();
      } finally {
        URL.revokeObjectURL(url);
      }
      images[name] = image;
    },
  }));
}
