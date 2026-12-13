import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collect, packageDirOf, productionDirs, render } from '../licenses.ts';

function pkg(root: string, rel: string, json: object, files: Record<string, string> = {}): string {
  const dir = join(root, rel);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(json));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe('packageDirOf', () => {
  it('findet den Ordner des Pakets, auch bei Scope und verschachtelten node_modules', () => {
    expect(packageDirOf('/app/node_modules/svelte/src/index.js')).toBe('/app/node_modules/svelte');
    expect(packageDirOf('/app/node_modules/@sveltejs/kit/src/runtime/client.js')).toBe('/app/node_modules/@sveltejs/kit');
    expect(packageDirOf('/app/node_modules/a/node_modules/b/index.js?commonjs-proxy')).toBe('/app/node_modules/a/node_modules/b');
  });
  it('ignoriert eigenen Code und virtuelle Module', () => {
    expect(packageDirOf('/app/apps/web/src/routes/+page.svelte')).toBeNull();
    expect(packageDirOf('\0virtual:foo')).toBeNull();
  });
});

describe('collect und render', () => {
  const root = mkdtempSync(join(tmpdir(), 'oq-licenses-'));
  const mit = 'MIT License\n\nCopyright (c) 2024 Someone';
  const a = pkg(root, 'node_modules/a', { name: 'a', version: '1.0.0', license: 'MIT' }, { LICENSE: mit });
  const b = pkg(root, 'node_modules/b', { name: 'b', version: '2.0.0', license: 'MIT' }, { 'LICENSE.md': mit });
  const c = pkg(root, 'node_modules/c', { name: 'c', version: '3.0.0', license: 'ISC', author: { name: 'Ann <ann@example.org>' } });
  const own = pkg(root, 'node_modules/@openquiz/core', { name: '@openquiz/core', version: '0.0.0', license: 'AGPL-3.0-or-later' });

  it('lässt Workspace-Pakete aus und führt Quellen je Paket zusammen', () => {
    const list = collect([
      { dirs: [a, own], use: 'web' },
      { dirs: [a, b, c], use: 'server/app' },
    ]);
    expect(list.map((x) => x.name)).toEqual(['a', 'b', 'c']);
    expect([...list[0]!.uses].sort()).toEqual(['server/app', 'web']);
  });

  it('stellt gleiche Lizenztexte zusammen und nennt Pakete ohne Lizenzdatei', () => {
    const text = render(collect([{ dirs: [a, b, c], use: 'web' }]), 'Kopf');
    expect(text.startsWith('Kopf')).toBe(true);
    expect(text).toContain('3 Komponenten');
    expect(text.match(/Copyright \(c\) 2024 Someone/g)).toHaveLength(1);
    expect(text).toContain('a 1.0.0, b 2.0.0');
    expect(text).toContain('c 3.0.0: ISC, Copyright Ann');
  });

  it('nimmt aus der Lockfile nur Produktions-Pakete', () => {
    const lock = join(root, 'package-lock.json');
    writeFileSync(
      lock,
      JSON.stringify({
        packages: {
          '': {},
          'node_modules/a': {},
          'node_modules/dev-only': { dev: true },
          'node_modules/@openquiz/core': { link: true },
          'packages/core': {},
        },
      }),
    );
    expect(productionDirs(lock, root)).toEqual([join(root, 'node_modules/a')]);
  });
});
