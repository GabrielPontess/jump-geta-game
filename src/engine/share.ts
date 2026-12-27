import { GAME_URL } from '../config';
import { isTouchDevice } from './device';
// Vai junto do script do jogo, para não depender da rede na hora da derrota.
import PngWorker from './png-worker?worker&inline';

const FILE_NAME = 'jump-geta.png';

export type ShareOutcome = 'shared' | 'dismissed' | 'saved';

/**
 * Gera o PNG em um Worker: na thread do jogo, ele trava a tela por centenas de milissegundos em
 * aparelho lento. O `toBlob` não serve: espera o navegador ter folga e, com o jogo desenhando
 * sem parar, pode levar segundos.
 */
export async function toImageFile(canvas: HTMLCanvasElement): Promise<File> {
  const png = await encodeInWorker(canvas).catch(() => encodeHere(canvas));
  return new File([png], FILE_NAME, { type: 'image/png' });
}

async function encodeInWorker(canvas: HTMLCanvasElement): Promise<Blob> {
  const image = await createImageBitmap(canvas);
  const worker = new PngWorker();
  try {
    return await new Promise((resolve, reject) => {
      const fail = (): void => {
        reject(new Error('O Worker não gerou a imagem.'));
      };
      worker.onmessage = ({ data }: MessageEvent<Blob | undefined>) => {
        if (data) resolve(data);
        else fail();
      };
      worker.onerror = fail;
      worker.postMessage(image, [image]);
    });
  } finally {
    worker.terminate();
  }
}

/** Reserva para navegador antigo: trava a tela por um instante, mas a imagem sai. */
function encodeHere(canvas: HTMLCanvasElement): Blob {
  const base64 = canvas.toDataURL('image/png').split(',')[1] ?? '';
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))]);
}

/** Abre o menu de compartilhar do celular. Sem ele, baixa a imagem. */
export async function shareImage(file: File, text: string): Promise<ShareOutcome> {
  const data: ShareData = { files: [file], text, url: GAME_URL };
  if (hasShareMenu(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error) {
      // AbortError: a pessoa cancelou. InvalidStateError: o menu já está aberto.
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'AbortError' || name === 'InvalidStateError') return 'dismissed';
    }
  }
  download(file);
  return 'saved';
}

/** No computador, baixar a imagem é mais direto do que o menu do sistema. */
function hasShareMenu(data: ShareData): boolean {
  // Navegadores antigos não têm `canShare`, embora o tipo diga que sim.
  const { canShare } = navigator as Partial<Navigator>;
  return isTouchDevice() && Boolean(canShare?.call(navigator, data));
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  // O download começa depois do clique, então o endereço precisa durar um pouco mais.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
