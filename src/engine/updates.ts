import { registerSW } from 'virtual:pwa-register';

/** Guarda o jogo no aparelho e cuida da troca de versão. Quem decide a hora é o jogo. */
export class Updates {
  private hasNew = false;
  private hasTakenOver = false;
  private readonly takeOver: () => Promise<void>;

  /** Crie depois do carregamento, para os arquivos virem do cache em vez de baixar de novo. */
  constructor() {
    this.takeOver = registerSW({
      onNeedRefresh: () => {
        this.hasNew = true;
      },
      // Por padrão, o plugin recarregaria a página na hora, até no meio de uma partida.
      onNeedReload: () => {
        this.hasTakenOver = true;
      },
      onRegisteredSW: (_url, registration) => {
        document.addEventListener('visibilitychange', () => {
          // Sem internet, a procura falha, e o jogo segue na versão que tem.
          if (!document.hidden) registration?.update().catch(() => undefined);
        });
      },
    });
  }

  /** Há uma versão nova baixada, à espera da pessoa. */
  get isAvailable(): boolean {
    return this.hasNew;
  }

  /** A versão nova já assumiu, por aqui ou por outra aba. Falta recarregar a página. */
  get needsReload(): boolean {
    return this.hasTakenOver;
  }

  apply(): void {
    void this.takeOver();
  }

  /** Uma vez só: pedir de novo a cada quadro recomeçaria a abertura, sem nunca terminar. */
  reload(): void {
    this.hasTakenOver = false;
    location.reload();
  }
}
