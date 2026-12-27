/**
 * Gera o PNG fora da thread do jogo. Responde sem nada se o navegador não souber desenhar aqui:
 * um erro dentro do `async` não chegaria a quem pediu.
 */
self.onmessage = ({ data }: MessageEvent<ImageBitmap>): void => {
  encode(data).then(
    (png) => {
      self.postMessage(png);
    },
    () => {
      self.postMessage(undefined);
    },
  );
};

async function encode(image: ImageBitmap): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não oferece Canvas 2D no Worker.');
  ctx.drawImage(image, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
