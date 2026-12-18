import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file: string) => readFileSync(root + file, 'utf8');
const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n');
const matches = (pattern: RegExp, names: RegExp) =>
  files.filter((f) => names.test(f)).flatMap((f) => [...read(f).matchAll(pattern)].map((m) => `${f}: ${m[1]}`));

describe('Pinning', () => {
  it('nennt jede Action mit Commit-SHA', () => {
    const uses = matches(/\buses:\s*(\S+)/g, /^\.github\/workflows\//);
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.filter((u) => !/@[0-9a-f]{40}$/.test(u))).toEqual([]);
  });
  it('nennt jedes fremde Image in Dockerfiles, Compose-Dateien und CI mit Digest', () => {
    // Das eigene Image (mit Variablen) wählt OPENQUIZ_TAG.
    const images = matches(/^\s*(?:FROM|image:)\s+([^\s$]+)(?=\s|$)/gm, /Dockerfile$|^docker-compose.*\.yml$|^\.github\/workflows\//);
    expect(images.length).toBeGreaterThan(0);
    expect(images.filter((i) => !/@sha256:[0-9a-f]{64}$/.test(i))).toEqual([]);
  });
  it('nimmt das Playwright-Image in der Version von @playwright/test', () => {
    // Mit Digest zählt der Tag für Docker nicht: ein veraltetes Image liefe sonst unbemerkt weiter.
    const { devDependencies } = JSON.parse(read('package.json'));
    const tags = matches(/mcr\.microsoft\.com\/playwright:v([\d.]+)-noble/g, /^scripts\/.+\.sh$/);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.filter((t) => !t.endsWith(`: ${devDependencies['@playwright/test']}`))).toEqual([]);
  });
});
