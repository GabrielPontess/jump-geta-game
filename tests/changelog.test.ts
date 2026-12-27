import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const version = (file: string): string => (JSON.parse(read(file)) as { version: string }).version;

describe('CHANGELOG.md', () => {
  const releases = [...read('CHANGELOG.md').matchAll(/^## (.+)$/gm)].map(([, title]) => title);

  it('toda versão tem número e data', () => {
    expect(releases.length).toBeGreaterThan(0);
    for (const title of releases) expect(title).toMatch(/^\d+\.\d+\.\d+ \(\d{2}\/\d{2}\/\d{4}\)$/);
  });

  it('a mais nova é a do package.json', () => {
    expect(releases[0]?.split(' ')[0]).toBe(version('package.json'));
    expect(version('package-lock.json')).toBe(version('package.json'));
  });
});
