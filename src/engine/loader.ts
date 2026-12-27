export type Group = 'sprites' | 'sounds' | 'music';
export type Status = 'loading' | 'ready' | 'failed';

export interface Asset {
  group: Group;
  url: string;
  /** Tamanho aproximado, em bytes. Vale até o servidor informar o certo. */
  size: number;
  /** Deixa o arquivo pronto para uso. Se falhar, ele é baixado de novo. */
  prepare: (data: Blob) => unknown;
  /** Chamado quando as tentativas acabam. */
  giveUp?: () => void;
}

interface DownloadOptions {
  /** Ignora o cache, que pode ter guardado um arquivo estragado. */
  fresh: boolean;
  onBytes: (loaded: number, total: number | undefined) => void;
}

export type Download = (url: string, options: DownloadOptions) => Promise<Blob>;

interface Item {
  readonly asset: Asset;
  state: 'waiting' | Status;
  loaded: number;
  total: number;
}

const ATTEMPTS = 3;
/** Espera antes da segunda tentativa, em ms. Dobra a cada nova falha. */
const RETRY_DELAY = 500;
/** Poucos por vez: na fila do navegador, um arquivo pareceria parado sem estar. */
const PARALLEL = 6;
/** Sem receber nada por este tempo, em ms, a conexão é dada como perdida. */
const STALL = 20_000;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Baixa e prepara os arquivos do jogo, na ordem da lista. */
export class Loader {
  private readonly items: Item[];
  private active = 0;
  private best = 0;

  constructor(
    assets: readonly Asset[],
    private readonly onChange: () => void,
    private readonly download: Download = downloadFile,
    private readonly pause = wait,
  ) {
    this.items = assets.map((asset) => ({ asset, state: 'waiting', loaded: 0, total: asset.size }));
  }

  /** De 0 a 1. Nunca volta, nem quando um arquivo recomeça. */
  get progress(): number {
    const sum = (pick: (item: Item) => number) => this.items.reduce((n, item) => n + pick(item), 0);
    const total = sum((item) => item.total);
    const loaded = sum((item) => Math.min(item.loaded, item.total));
    this.best = Math.max(this.best, total > 0 ? loaded / total : 1);
    return this.best;
  }

  status(group: Group): Status {
    const states = this.items.filter((i) => i.asset.group === group).map((i) => i.state);
    if (states.some((state) => state === 'waiting' || state === 'loading')) return 'loading';
    return states.includes('failed') ? 'failed' : 'ready';
  }

  /** Começa a baixar. Chamado de novo, repete só o que falhou. */
  start(): void {
    for (const item of this.items) if (item.state === 'failed') item.state = 'waiting';
    this.fill();
    this.onChange();
  }

  private fill(): void {
    for (const item of this.items) {
      if (this.active >= PARALLEL) return;
      if (item.state === 'waiting') void this.load(item);
    }
  }

  private async load(item: Item): Promise<void> {
    item.state = 'loading';
    this.active++;
    const ready = await this.attempt(item);
    this.active--;
    item.state = ready ? 'ready' : 'failed';
    if (ready) item.loaded = item.total;
    else item.asset.giveUp?.();
    this.fill();
    this.onChange();
  }

  private async attempt(item: Item): Promise<boolean> {
    for (let i = 0; i < ATTEMPTS; i++) {
      if (i > 0) await this.pause(RETRY_DELAY * 2 ** (i - 1));
      item.loaded = 0;
      try {
        const data = await this.download(item.asset.url, {
          fresh: i > 0,
          onBytes: (loaded, total) => {
            item.loaded = loaded;
            if (total) item.total = total;
            this.onChange();
          },
        });
        await item.asset.prepare(data);
        return true;
      } catch (error) {
        console.warn(`Falha ao carregar ${item.asset.url}, tentativa ${i + 1}.`, error);
      }
    }
    return false;
  }
}

async function downloadFile(url: string, { fresh, onBytes }: DownloadOptions): Promise<Blob> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stillAlive = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      controller.abort();
    }, STALL);
  };

  stillAlive();
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: fresh ? 'reload' : 'default',
    });
    const type = response.headers.get('content-type') ?? '';
    // Alguns servidores e redes de hotel respondem com uma página no lugar do arquivo.
    if (!response.ok || !response.body || type.startsWith('text/html')) {
      throw new Error(`Resposta inesperada: ${response.status} ${type}`);
    }
    const total = Number(response.headers.get('content-length')) || undefined;
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(chunks, { type });
      stillAlive();
      chunks.push(value);
      loaded += value.length;
      onBytes(loaded, total);
    }
  } finally {
    clearTimeout(timer);
  }
}

/** O que a tela mostra: o grupo que está carregando ou o que a pessoa pode decidir. */
export type Step = Group | 'blocked' | 'incomplete' | 'slowMusic' | 'done';

/** `slow` diz se a espera já passou do razoável. Só a trilha pode ficar para depois. */
export function nextStep(status: Record<Group, Status>, slow: boolean): Step {
  if (status.sprites === 'failed') return 'blocked';
  if (status.sprites === 'loading') return 'sprites';
  if (status.sounds === 'loading') return 'sounds';
  if (status.sounds === 'failed' || status.music === 'failed') return 'incomplete';
  if (status.music === 'loading') return slow ? 'slowMusic' : 'music';
  return 'done';
}
