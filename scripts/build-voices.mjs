// Gera as falas de Ceci com a ElevenLabs. A chave vem de ELEVENLABS_API_KEY, no .env.
// Uso: npm run voices                  gera só as falas que faltam
//      npm run voices -- pt/slashed-2  refaz as falas indicadas
import { access, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const MODEL = 'eleven_v4';
/** Laura: jovem, americana e debochada. Alternativa: Jessica, cgSgspJ2msm6clMCkdW9. */
const VOICE_ID = 'FGY2WhTYpPnrIDTdsKH5';
/** Pouca estabilidade deixa a atuação mais expressiva. */
const VOICE_SETTINGS = { stability: 0.3, similarity_boost: 0.8 };
/** Falas geradas ao mesmo tempo e limite de cada pedido, em ms. */
const PARALLEL = 2;
const TIMEOUT = 30_000;

/**
 * Falas por idioma e evento do jogo. Entre colchetes, a direção de voz, que não é lida.
 * Os sons de pulo servem para os dois idiomas e ficam fora das pastas deles.
 */
const LINES = {
  common: {
    jumped: ['[light effort] Hup!', '[light effort] Hop!', '[light effort] Hep!'],
    doubleJumped: ['[light effort] Hah!', '[strong effort] Hyah!'],
  },
  en: {
    started: [
      "[confident] Geta on. Let's go!",
      '[playfully] Try to keep up!',
      '[confident] One blade. No brakes.',
    ],
    slashed: [
      '[shouting] Not today!',
      '[excited] Sliced!',
      '[smug] Too slow!',
      '[shouting] Out of my way!',
      '[smug] Clean cut.',
    ],
    charged: ["[confident] Blade's ready.", '[excited] Ready for another!'],
    goldCollected: ['[delighted] Ooh, shiny!', '[excited] Jackpot!'],
    recordBeaten: [
      '[excited] New record!',
      "[excited] That's my best yet!",
      '[smug] Nobody runs like me!',
    ],
    died: [
      '[in pain] Ow! My geta!',
      '[groaning] Okay... that one hurt.',
      '[frustrated] I had that!',
      '[determined] One more try!',
    ],
    resumed: ['[confident] Back to it!'],
  },
  pt: {
    started: ['[excited] A mãe tá on!', '[shouting] Taca-lhe pau!'],
    slashed: [
      '[shouting] Hoje não!',
      '[shouting] Receba!',
      '[shouting, fast] Fatiou, passou!',
      '[shouting, fast] Calma, calabreso!',
      '[shouting] Vrau!',
      '[shouting, fast] Nós te quebra e te devolve!',
    ],
    charged: ['[excited] Tá afiada!', '[shouting] Pode vir!'],
    goldCollected: ['[excited] Tô rica!', '[excited] Aí sim!'],
    recordBeaten: ['[shouting] É tetra!', '[excited] Haja coração!', '[shouting] Respeita!'],
    died: [
      '[shouting] Que deselegante!',
      '[shouting] Morri!',
      '[shouting] Ai, minha geta!',
      '[excited] Deu ruim!',
      '[frustrated, loud] Hoje sim!',
    ],
    resumed: ['[shouting] Voltei, Brasil!'],
  },
};

const fileOf = (name) => fileURLToPath(new URL(`../src/voices/${name}.mp3`, import.meta.url));
const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );

const all = Object.entries(LINES).flatMap(([folder, cues]) => {
  const isCommon = folder === 'common';
  return Object.entries(cues).flatMap(([cue, texts]) =>
    texts.map((text, i) => ({
      name: `${isCommon ? '' : `${folder}/`}${cue}-${i + 1}`,
      language: isCommon ? 'en' : folder,
      text,
    })),
  );
});
const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !all.some((line) => line.name === name));
if (unknown.length > 0) throw new Error(`Fala desconhecida: ${unknown.join(', ')}`);

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('Falta ELEVENLABS_API_KEY no .env.');

async function generate({ name, language, text }) {
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_64`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        language_code: language,
        voice_settings: VOICE_SETTINGS,
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  );
  if (!response.ok) throw new Error(`${name}: ${response.status} ${await response.text()}`);
  await writeFile(fileOf(name), new Uint8Array(await response.arrayBuffer()));
  console.log(`${name}: ${text}`);
}

const pending = [];
for (const line of all) {
  const wanted = asked.length > 0 ? asked.includes(line.name) : !(await exists(fileOf(line.name)));
  if (wanted) pending.push(line);
}

/** Se uma fala falhar, as outras continuam. Rodar de novo gera só as que faltaram. */
async function work() {
  for (let line = pending.shift(); line; line = pending.shift()) {
    try {
      await generate(line);
    } catch (error) {
      console.error(String(error));
      process.exitCode = 1;
    }
  }
}
await Promise.all(Array.from({ length: PARALLEL }, work));
