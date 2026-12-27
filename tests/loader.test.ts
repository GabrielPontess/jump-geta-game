import { describe, expect, it, vi } from 'vitest';
import { Loader, nextStep, type Asset, type Download } from '../src/engine/loader';

const asset = (url: string, extra: Partial<Asset> = {}): Asset => ({
  group: 'sprites',
  url,
  size: 100,
  prepare: () => undefined,
  ...extra,
});

const noWait = () => Promise.resolve();
const ok: Download = () => Promise.resolve(new Blob(['x']));
const fail: Download = () => Promise.reject(new Error('sem rede'));

describe('Loader', () => {
  it('prepara todos os arquivos e termina em 100%', async () => {
    const prepare = vi.fn();
    const assets = Array.from({ length: 20 }, (_, i) => asset(`${i}`, { prepare }));
    const loader = new Loader(assets, () => undefined, ok, noWait);
    expect(loader.progress).toBe(0);
    loader.start();
    await vi.waitFor(() => {
      expect(loader.status('sprites')).toBe('ready');
    });
    expect(prepare).toHaveBeenCalledTimes(20);
    expect(loader.progress).toBe(1);
  });

  it('baixa poucos por vez, na ordem da lista', () => {
    const urls: string[] = [];
    const never: Download = (url) => {
      urls.push(url);
      return new Promise(() => undefined);
    };
    const assets = Array.from({ length: 20 }, (_, i) => asset(`${i}`));
    new Loader(assets, () => undefined, never, noWait).start();
    expect(urls).toEqual(['0', '1', '2', '3', '4', '5']);
  });

  it('tenta 3 vezes e, na repetição, ignora o cache', async () => {
    const fresh: boolean[] = [];
    const download: Download = (_url, options) => {
      fresh.push(options.fresh);
      return fresh.length < 3 ? fail('', options) : ok('', options);
    };
    const loader = new Loader([asset('a')], () => undefined, download, noWait);
    loader.start();
    await vi.waitFor(() => {
      expect(loader.status('sprites')).toBe('ready');
    });
    expect(fresh).toEqual([false, true, true]);
  });

  it('um arquivo estragado também é baixado de novo', async () => {
    const prepare = vi.fn().mockRejectedValueOnce(new Error('estragado')).mockResolvedValue(null);
    const loader = new Loader([asset('a', { prepare })], () => undefined, ok, noWait);
    loader.start();
    await vi.waitFor(() => {
      expect(loader.status('sprites')).toBe('ready');
    });
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('desiste depois da terceira, e start repete só o que falhou', async () => {
    const giveUp = vi.fn();
    const urls: string[] = [];
    let online = false;
    const download: Download = (url, options) => {
      urls.push(url);
      return url === 'a' || online ? ok(url, options) : fail(url, options);
    };
    const assets = [asset('a'), asset('b', { group: 'sounds', giveUp })];
    const loader = new Loader(assets, () => undefined, download, noWait);
    loader.start();
    await vi.waitFor(() => {
      expect(loader.status('sounds')).toBe('failed');
    });
    expect(loader.status('sprites')).toBe('ready');
    expect(giveUp).toHaveBeenCalledOnce();
    expect(urls).toEqual(['a', 'b', 'b', 'b']);

    online = true;
    loader.start();
    expect(loader.status('sounds')).toBe('loading');
    await vi.waitFor(() => {
      expect(loader.status('sounds')).toBe('ready');
    });
    expect(urls).toEqual(['a', 'b', 'b', 'b', 'b']);
  });

  it('o progresso usa o tamanho real e nunca volta', async () => {
    const seen: number[] = [];
    let attempts = 0;
    const download: Download = (url, options) => {
      options.onBytes(attempts === 0 ? 300 : 100, 400);
      return attempts++ === 0 ? fail(url, options) : ok(url, options);
    };
    const loader = new Loader([asset('a')], () => seen.push(loader.progress), download, noWait);
    loader.start();
    await vi.waitFor(() => {
      expect(loader.progress).toBe(1);
    });
    expect(seen).toContain(0.75);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('grupo sem arquivos conta como pronto', () => {
    expect(new Loader([], () => undefined, ok, noWait).status('music')).toBe('ready');
  });
});

describe('nextStep', () => {
  const ready = { sprites: 'ready', sounds: 'ready', music: 'ready' } as const;

  it('só libera o jogo com tudo pronto', () => {
    expect(nextStep(ready, false)).toBe('done');
    expect(nextStep({ ...ready, sprites: 'loading' }, true)).toBe('sprites');
    expect(nextStep({ ...ready, sounds: 'loading' }, true)).toBe('sounds');
    expect(nextStep({ ...ready, music: 'loading' }, false)).toBe('music');
  });

  it('sem sprite não dá para jogar, sem som dá', () => {
    expect(nextStep({ ...ready, sprites: 'failed', sounds: 'failed' }, false)).toBe('blocked');
    expect(nextStep({ ...ready, sounds: 'failed', music: 'loading' }, false)).toBe('incomplete');
    expect(nextStep({ ...ready, music: 'failed' }, false)).toBe('incomplete');
  });

  it('deixa pular a espera só quando falta a trilha', () => {
    expect(nextStep({ ...ready, music: 'loading' }, true)).toBe('slowMusic');
  });
});
