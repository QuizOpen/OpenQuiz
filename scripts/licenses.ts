// Liste der Open-Source-Komponenten mit Lizenztexten (wird als /licenses.txt ausgeliefert).
//
// Zwei Quellen, zusammengeführt:
//   - Web: die Pakete, die tatsächlich im Bundle der Oberfläche stecken (apps/web/vite.config.ts übergibt die Modul-Pfade).
//     Eigene Workspace-Pakete (@openquiz/*) sind kein Fremdcode und fehlen hier.
//   - Betrieb: alle Produktions-Abhängigkeiten aus package-lock.json (Einträge ohne `dev`-Flag): Server und Android-Hülle.
//
// Die Datei läuft ohne Build unter Node 24 (Typen werden entfernt) und wird von apps/web/vite.config.ts importiert.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `web`: steckt im Bundle der Oberfläche. `server/app`: Produktions-Abhängigkeit von Server oder Android-Hülle. */
export type Use = 'web' | 'server/app';

export interface Component {
  name: string;
  version: string;
  license: string;
  url: string | null;
  author: string | null;
  /** Lizenz- und Hinweisdateien des Pakets (LICENSE, NOTICE …), leer wenn es keine mitliefert. */
  texts: string[];
  uses: Set<Use>;
}

const NODE_MODULES = /(?:^|[\\/])node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/g;
const TEXT_FILE = /^(licen[cs]e|copying|notice|unlicen[cs]e)(?:[-_.].*)?$/i;

/** Paketordner (`…/node_modules/@scope/name`) zu einer Moduldatei; `null`, wenn sie nicht aus node_modules stammt. */
export function packageDirOf(moduleId: string): string | null {
  const clean = moduleId.split('?')[0]!;
  let last: RegExpExecArray | null = null;
  for (const m of clean.matchAll(NODE_MODULES)) last = m;
  if (!last) return null;
  return clean.slice(0, last.index + last[0].length);
}

/** Pakete aus der Lockfile, die zur Laufzeit gebraucht werden (ohne `dev`, ohne Workspace-Links). */
export function productionDirs(lockfile: string, root: string): string[] {
  const lock = JSON.parse(readFileSync(lockfile, 'utf8')) as { packages: Record<string, { dev?: boolean; link?: boolean }> };
  return Object.entries(lock.packages)
    .filter(([key, p]) => key.includes('node_modules/') && !p.dev && !p.link)
    .map(([key]) => join(root, key));
}

function licenseName(pkg: { license?: unknown; licenses?: unknown }): string {
  const l = pkg.license ?? pkg.licenses;
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map((x) => (typeof x === 'string' ? x : (x as { type?: string }).type ?? '?')).join(' OR ');
  if (l && typeof l === 'object') return (l as { type?: string }).type ?? 'unbekannt';
  return 'unbekannt';
}

function authorName(pkg: { author?: unknown }): string | null {
  const a = pkg.author;
  const name = typeof a === 'string' ? a : (a as { name?: string } | undefined)?.name;
  return name?.replace(/\s*[<(].*$/, '').trim() || null;
}

function repoUrl(pkg: { homepage?: unknown; repository?: unknown }): string | null {
  const repo = pkg.repository;
  const raw = typeof repo === 'string' ? repo : (repo as { url?: string } | undefined)?.url;
  const url = typeof pkg.homepage === 'string' && pkg.homepage ? pkg.homepage : raw;
  if (!url) return null;
  return url.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '').replace(/^github:/, 'https://github.com/');
}

/** Liest Name, Version, Lizenz und Lizenztexte eines Pakets; `null` bei Workspace-Paketen und Ordnern ohne package.json. */
export function readComponent(dir: string): Component | null {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) return null;
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  if (!pkg.name || String(pkg.name).startsWith('@openquiz/')) return null;
  const texts = readdirSync(dir)
    .filter((f) => TEXT_FILE.test(f.replace(/\.(md|txt)$/i, '')))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8').trim())
    .filter(Boolean);
  return { name: pkg.name, version: pkg.version ?? '', license: licenseName(pkg), url: repoUrl(pkg), author: authorName(pkg), texts, uses: new Set() };
}

/** Fasst Pakete aus mehreren Ordnern zusammen: ein Eintrag je Name und Version. */
export function collect(sources: { dirs: Iterable<string>; use: Use }[]): Component[] {
  const byKey = new Map<string, Component>();
  for (const { dirs, use } of sources) {
    for (const dir of dirs) {
      const c = readComponent(dir);
      if (!c) continue;
      const key = `${c.name}@${c.version}`;
      const known = byKey.get(key);
      if (known) known.uses.add(use);
      else byKey.set(key, { ...c, uses: new Set([use]) });
    }
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Text der Datei: Übersicht aller Pakete, danach die Lizenztexte; Pakete mit gleichem Text stehen zusammen. */
export function render(components: Component[], header: string): string {
  const lines = [header.trim(), '', `${components.length} Komponenten`, ''];
  for (const c of components) {
    const where = [...c.uses].sort().join(', ');
    lines.push(`${c.name} ${c.version}  –  ${c.license}  (${where})${c.url ? `  ${c.url}` : ''}`);
  }

  const groups = new Map<string, { text: string; names: string[] }>();
  const without: Component[] = [];
  for (const c of components) {
    if (!c.texts.length) {
      without.push(c);
      continue;
    }
    const text = c.texts.join('\n\n');
    const key = normalize(text);
    const g = groups.get(key) ?? { text, names: [] };
    g.names.push(`${c.name} ${c.version}`);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    lines.push('', '='.repeat(78), g.names.join(', '), '='.repeat(78), '', g.text);
  }
  if (without.length) {
    lines.push('', '='.repeat(78), 'Ohne Lizenzdatei im Paket (Lizenz laut package.json)', '='.repeat(78), '');
    for (const c of without) lines.push(`${c.name} ${c.version}: ${c.license}${c.author ? `, Copyright ${c.author}` : ''}`);
  }
  return `${lines.join('\n')}\n`;
}
