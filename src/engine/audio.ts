// O nome publicado muda com o conteúdo, então o app instalado não baixa a trilha duas vezes.
import MUSIC_URL from '../music/soundtrack.mp3';
import type { Language } from '../texts';
import { playJingle } from './jingle';
import type { Asset } from './loader';
import { firstSound, pickLine, VOICE_URLS, type VoiceCue } from './voices';

/** Notas dos sons gerados por código, em Hz. */
const MELODIES = {
  gem: [988, 1319],
  gold: [1047, 1319, 1568, 2093],
  charged: [1175, 1760],
} as const;

type Melody = keyof typeof MELODIES;

const NOTE_DURATION = 0.07;
/** Mais alto que a trilha e mais baixo que o pulo, que toca junto. */
const MELODY_VOLUME = 0.22;
const SLASH_DURATION = 0.22;
const SLASH_VOLUME = 0.9;

/** Acima de 1, a voz de Ceci fica mais fina e mais rápida, como nos jogos antigos. */
const VOICE_RATE = 1.08;
/** Falas que cortam a que estiver tocando. As outras esperam a próxima chance. */
const URGENT: readonly VoiceCue[] = ['started', 'died'];
/** Sons de esforço. Tocam o tempo todo, então qualquer fala passa por cima deles. */
const GRUNTS: readonly VoiceCue[] = ['jumped', 'doubleJumped'];
/** Depois deste tempo, em ms, a fala de início chegaria fora de hora. */
const VOICE_PATIENCE = 1500;

/** Espera da música de derrota, em segundos: ela entra quando Ceci termina de falar. */
const DEFEAT_WAIT = { min: 0.6, max: 1.4 } as const;
/** Silêncio no fim das falas, em segundos. */
const VOICE_TAIL = 0.25;

/** Tamanhos aproximados, em bytes, para a barra de carregamento. */
const MUSIC_SIZE = 4_150_000;
const SOUND_SIZE = 13_000;
const DECODE_RATE = 44_100;

/** Se o jogo abriu do que está guardado no aparelho. Navegador antigo pode não ter o recurso. */
function isStored(): boolean {
  const { serviceWorker } = navigator as Partial<Navigator>;
  return Boolean(serviceWorker?.controller);
}

/**
 * Efeitos usam Web Audio, que toca sem atraso e pode sobrepor sons.
 * A trilha usa um elemento de áudio, que não precisa decodificar a música inteira antes.
 */
export class GameAudio {
  private context: AudioContext | undefined;
  private opened = false;
  private readonly voices = new Map<string, AudioBuffer[]>();
  private readonly lastLine = new Map<VoiceCue, number>();
  private wake: () => void = ignore;
  /** Cumprida quando o navegador libera o som. */
  private readonly awake = new Promise<void>((resolve) => {
    this.wake = resolve;
  });
  private speaking: { cue: VoiceCue; source: AudioBufferSourceNode } | undefined;
  /** Volume da música de derrota que está tocando. */
  private defeat: GainNode | undefined;
  private readonly music = new Audio();
  private musicWanted = false;

  constructor(
    private muted: boolean,
    private language: Language,
  ) {
    this.music.preload = 'none';
    this.music.loop = true;
    this.music.volume = 0.25;
  }

  /**
   * O que baixar antes da partida. Com o som desligado, a trilha fica para quando religar, a não
   * ser que já esteja no aparelho. Nesse caso, ela vem inteira para a memória: o service worker
   * não entrega áudio em partes, e sem isso o Safari não toca.
   */
  assets(): Asset[] {
    const sound = (url: string, use: (buffer: AudioBuffer) => void): Asset => ({
      group: 'sounds',
      url,
      size: SOUND_SIZE,
      prepare: async (data) => {
        use(await decode(data));
      },
    });
    const voices = [...VOICE_URLS].flatMap(([cue, urls]) =>
      urls.map((url) =>
        sound(url, (buffer) => this.voices.set(cue, [...(this.voices.get(cue) ?? []), buffer])),
      ),
    );
    const streamMusic = (): void => {
      this.useMusic(MUSIC_URL);
    };
    if (this.muted && !isStored()) {
      streamMusic();
      return voices;
    }
    const music: Asset = {
      group: 'music',
      url: MUSIC_URL,
      size: MUSIC_SIZE,
      prepare: (data) => {
        // Já está na memória: abrir agora evita o atraso no começo da partida.
        this.music.preload = 'auto';
        this.useMusic(URL.createObjectURL(data));
      },
      // Última chance: tocar enquanto baixa.
      giveUp: streamMusic,
    };
    return [...voices, music];
  }

  /** Se `unlock` já foi chamado. */
  get isOpen(): boolean {
    return this.opened;
  }

  /**
   * Chame em um gesto da pessoa: antes disso, o navegador bloqueia o som. A primeira vez pode
   * travar a página por uns 0,3 s. Aberta antes do gesto, a saída não trava, mas os sons
   * demoram 1 s ou mais para funcionar.
   */
  unlock(): void {
    if (!this.opened) this.context = openOutput();
    this.opened = true;
    if (this.context?.state === 'running') this.wake();
    else this.context?.resume().then(this.wake, ignore);
    if (this.musicWanted && this.music.paused) this.playMusic();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.music.pause();
      this.stopVoice();
      this.stopDefeat();
    } else if (this.musicWanted) this.playMusic();
  }

  /** As falas dos dois idiomas já estão na memória, então a troca vale na hora. */
  setLanguage(language: Language): void {
    this.language = language;
    this.lastLine.clear();
    this.stopVoice();
  }

  /**
   * Ceci diz uma das falas do evento, a não ser que já esteja no meio de outra. Devolve quantos
   * segundos a fala dura.
   */
  playVoice(cue: VoiceCue): number {
    const { context } = this;
    const lines = this.voices.get(`${this.language}/${cue}`) ?? this.voices.get(cue);
    if (this.muted || !lines || context?.state !== 'running') return 0;
    const busy = this.speaking && !GRUNTS.includes(this.speaking.cue);
    if (busy && !URGENT.includes(cue)) return 0;
    const line = pickLine(lines.length, this.lastLine.get(cue));
    const buffer = lines[line];
    if (!buffer) return 0;

    this.stopVoice();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = VOICE_RATE;
    source.connect(context.destination);
    source.onended = () => {
      if (this.speaking?.source === source) this.speaking = undefined;
    };
    const offset = firstSound(buffer.getChannelData(0)) / buffer.sampleRate;
    source.start(0, offset);
    this.speaking = { cue, source };
    this.lastLine.set(cue, line);
    return (buffer.duration - offset) / VOICE_RATE;
  }

  /** No primeiro gesto, a partida começa um pouco antes de o navegador liberar o som. */
  async playVoiceWhenReady(cue: VoiceCue, stillWanted: () => boolean): Promise<void> {
    const asked = performance.now();
    await this.awake;
    if (performance.now() - asked < VOICE_PATIENCE && stillWanted()) this.playVoice(cue);
  }

  stopVoice(): void {
    this.speaking?.source.stop();
    this.speaking = undefined;
  }

  /** A trilha para, Ceci cai e reclama, e a música de derrota entra em seguida. */
  playDefeat(): void {
    this.stopMusic();
    const speech = this.playVoice('died') - VOICE_TAIL;
    const { context } = this;
    if (this.muted || context?.state !== 'running') return;
    const wait = Math.min(DEFEAT_WAIT.max, Math.max(DEFEAT_WAIT.min, speech));
    const now = context.currentTime;
    this.defeat = context.createGain();
    this.defeat.connect(context.destination);
    playJingle(context, this.defeat, now, now + wait);
  }

  /** Some em um instante, sem estalo. */
  private stopDefeat(): void {
    this.defeat?.gain.setTargetAtTime(0, this.defeat.context.currentTime, 0.015);
    this.defeat = undefined;
  }

  /** Toca as notas da melodia em sequência, geradas na hora. A última ressoa até sumir. */
  playMelody(melody: Melody): void {
    const { context } = this;
    if (this.muted || context?.state !== 'running') return;
    const notes = MELODIES[melody];
    const start = context.currentTime;
    const lastNote = start + (notes.length - 1) * NOTE_DURATION;
    const end = lastNote + 0.35;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = 'square';
    notes.forEach((pitch, i) => {
      oscillator.frequency.setValueAtTime(pitch, start + i * NOTE_DURATION);
    });
    volume.gain.setValueAtTime(MELODY_VOLUME, start);
    volume.gain.setValueAtTime(MELODY_VOLUME, lastNote);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }

  /** Som do corte: um sopro de ruído que vai do agudo ao grave, gerado na hora. */
  playSlash(): void {
    const { context } = this;
    if (this.muted || context?.state !== 'running') return;
    const length = Math.round(context.sampleRate * SLASH_DURATION);
    const noise = context.createBuffer(1, length, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;

    const start = context.currentTime;
    const end = start + SLASH_DURATION;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(7000, start);
    filter.frequency.exponentialRampToValueAtTime(900, end);
    volume.gain.setValueAtTime(SLASH_VOLUME, start);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    source.connect(filter).connect(volume).connect(context.destination);
    source.start(start);
  }

  /** Com o som desligado, só anota o pedido: tocar em silêncio baixaria a trilha à toa. */
  playMusic(): void {
    this.musicWanted = true;
    this.stopDefeat();
    if (!this.muted && this.music.src) this.music.play().catch(ignore);
  }

  /** Se a partida já começou, a trilha entra agora. */
  private useMusic(url: string): void {
    this.music.src = url;
    if (this.musicWanted) this.playMusic();
  }

  pauseMusic(): void {
    this.musicWanted = false;
    this.stopDefeat();
    this.music.pause();
  }

  stopMusic(): void {
    this.pauseMusic();
    this.music.currentTime = 0;
  }
}

/** Sem saída de som no aparelho, o jogo segue mudo. */
function openOutput(): AudioContext | undefined {
  try {
    return new AudioContext();
  } catch {
    return undefined;
  }
}

/** Decodifica sem depender da saída de som, que pode não existir. */
async function decode(data: Blob): Promise<AudioBuffer> {
  return new OfflineAudioContext(1, 1, DECODE_RATE).decodeAudioData(await data.arrayBuffer());
}

/** Som é complemento: se o navegador recusar, o jogo segue mudo. */
function ignore(): void {
  // Nada a fazer.
}
