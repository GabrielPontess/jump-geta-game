import type { Language } from '../texts';

/** `localStorage` lança erro quando o navegador bloqueia dados do site. O jogo segue sem salvar. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sem armazenamento, o valor vale só para esta visita.
  }
}

const BEST_KEY = 'jump-geta:best';
const MUTED_KEY = 'jump-geta:muted';
const LANGUAGE_KEY = 'jump-geta:language';

export function loadBest(): number {
  const best = Number(read(BEST_KEY));
  return Number.isSafeInteger(best) && best > 0 ? best : 0;
}

/** Nunca troca por um menor: outra aba pode ter salvado um recorde maior. */
export function saveBest(best: number): void {
  if (best > loadBest()) write(BEST_KEY, String(best));
}

export function loadMuted(): boolean {
  return read(MUTED_KEY) === 'true';
}

export function saveMuted(muted: boolean): void {
  write(MUTED_KEY, String(muted));
}

/** Português, a não ser que a pessoa tenha escolhido inglês. */
export function loadLanguage(): Language {
  return read(LANGUAGE_KEY) === 'en' ? 'en' : 'pt';
}

export function saveLanguage(language: Language): void {
  write(LANGUAGE_KEY, language);
}

const NICK_KEY = 'jump-geta:nick';
const PLAYER_KEY = 'jump-geta:player-key';

export function loadNick(): string | null {
  return read(NICK_KEY);
}

/** `null` apaga o nick salvo. */
export function saveNick(nick: string | null): void {
  if (nick !== null) {
    write(NICK_KEY, nick);
    return;
  }
  try {
    localStorage.removeItem(NICK_KEY);
  } catch {
    // Sem armazenamento, não há o que apagar.
  }
}

/** Chave que prova, no ranking, que o nick é deste aparelho. É criada na primeira visita. */
export function loadPlayerKey(): string {
  const saved = read(PLAYER_KEY);
  if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
  // `randomUUID` seria mais curto, mas não existe fora de HTTPS, como ao testar no celular.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const created = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  write(PLAYER_KEY, created);
  return created;
}
