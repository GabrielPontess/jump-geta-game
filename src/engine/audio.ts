import { assetUrl } from './assets';
import type { Asset } from './loader';
import { firstSound, pickLine, VOICE_URLS, type VoiceCue } from './voices';

const EFFECTS = { jump: 'no.mp3', death: 'screaming.mp3', record: 'got-it.mp3' } as const;

export type Effect = keyof typeof EFFECTS;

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

const MUSIC_URL = assetUrl('audio/soundtrack.mp3');
/** Tamanhos aproximados, em bytes, para a barra de carregamento. */
const MUSIC_SIZE = 3_150_000;
const SOUND_SIZE = 13_000;
const DECODE_RATE = 44_100;

/**
 * Efeitos usam Web Audio, que toca sem atraso e pode sobrepor sons.
 * A trilha usa um elemento de áudio, que não precisa decodificar a música inteira antes.
 */
export class GameAudio {
  private context: AudioContext | undefined;
  private opened = false;
  private readonly buffers = new Map<Effect, AudioBuffer>();
  private readonly voices = new Map<string, AudioBuffer[]>();
  private readonly lastLine = new Map<VoiceCue, number>();
  private wake: () => void = ignore;
  /** Cumprida quando o navegador libera o som. */
  private readonly awake = new Promise<void>((resolve) => {
    this.wake = resolve;
  });
  private speaking: { cue: VoiceCue; source: AudioBufferSourceNode } | undefined;
  private readonly music = new Audio();
  private musicWanted = false;

  constructor(private muted: boolean) {
    this.music.preload = 'none';
    this.music.loop = true;
    this.music.volume = 0.25;
  }

  /** O que baixar antes da partida. Com o som desligado, a trilha fica para quando religar. */
  assets(): Asset[] {
    const sound = (url: string, use: (buffer: AudioBuffer) => void): Asset => ({
      group: 'sounds',
      url,
      size: SOUND_SIZE,
      prepare: async (data) => {
        use(await decode(data));
      },
    });
    const effects = (Object.keys(EFFECTS) as Effect[]).map((name) =>
      sound(assetUrl(`audio/${EFFECTS[name]}`), (buffer) => this.buffers.set(name, buffer)),
    );
    const voices = [...VOICE_URLS].flatMap(([cue, urls]) =>
      urls.map((url) =>
        sound(url, (buffer) => this.voices.set(cue, [...(this.voices.get(cue) ?? []), buffer])),
      ),
    );
    const streamMusic = (): void => {
      this.useMusic(MUSIC_URL);
    };
    if (this.muted) {
      streamMusic();
      return [...effects, ...voices];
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
    return [...effects, ...voices, music];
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
    } else if (this.musicWanted) this.playMusic();
  }

  /** `rate` acima de 1 deixa o som mais agudo e mais curto. */
  play(effect: Effect, rate = 1): void {
    const buffer = this.buffers.get(effect);
    if (this.muted || !buffer || this.context?.state !== 'running') return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(this.context.destination);
    source.start();
  }

  /** Ceci diz uma das falas do evento. Devolve se ela falou, para quem chama ter outra opção. */
  playVoice(cue: VoiceCue): boolean {
    const { context } = this;
    const lines = this.voices.get(cue);
    if (this.muted || !lines || context?.state !== 'running') return false;
    const busy = this.speaking && !GRUNTS.includes(this.speaking.cue);
    if (busy && !URGENT.includes(cue)) return false;
    const line = pickLine(lines.length, this.lastLine.get(cue));
    const buffer = lines[line];
    if (!buffer) return false;

    this.stopVoice();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = VOICE_RATE;
    source.connect(context.destination);
    source.onended = () => {
      if (this.speaking?.source === source) this.speaking = undefined;
    };
    source.start(0, firstSound(buffer.getChannelData(0)) / buffer.sampleRate);
    this.speaking = { cue, source };
    this.lastLine.set(cue, line);
    return true;
  }

  /** Durante uma fala, Ceci pula calada. Sem os sons de esforço, toca o efeito de pulo. */
  playJump(isDouble: boolean): void {
    const cue = isDouble ? 'doubleJumped' : 'jumped';
    if (this.voices.has(cue)) this.playVoice(cue);
    else this.play('jump', isDouble ? 1.25 : 1);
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
    if (!this.muted && this.music.src) this.music.play().catch(ignore);
  }

  /** Se a partida já começou, a trilha entra agora. */
  private useMusic(url: string): void {
    this.music.src = url;
    if (this.musicWanted) this.playMusic();
  }

  pauseMusic(): void {
    this.musicWanted = false;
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
