import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Entry {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

const { packages } = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8')) as {
  packages: Record<string, Entry>;
};

/** Sucht wie Node: erst im Ordner des Pakets, dann in jedem darüber. */
function installed(from: string, name: string): boolean {
  for (let dir = from; ; dir = dir.slice(0, Math.max(dir.lastIndexOf('/'), 0))) {
    if (packages[`${dir ? `${dir}/` : ''}node_modules/${name}`]) return true;
    if (!dir) return false;
  }
}

describe('Lockfile', () => {
  it('enthält jedes Paket, das ein anderes verlangt', () => {
    // npm lässt bei Overrides Einträge weg, und `npm ci` meldet das nicht.
    const required = Object.entries(packages).flatMap(([from, entry]) =>
      Object.keys({
        ...entry.dependencies,
        ...entry.devDependencies,
        ...entry.optionalDependencies,
        ...entry.peerDependencies,
      })
        .filter((name) => !entry.peerDependenciesMeta?.[name]?.optional)
        .map((name) => ({ from, name })),
    );
    expect(required.length).toBeGreaterThan(0);
    const missing = required.filter(({ from, name }) => !installed(from, name));
    expect(missing.map(({ from, name }) => `${from || 'package.json'}: ${name}`)).toEqual([]);
  });
});
