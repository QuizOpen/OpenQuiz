// Version der App. Sie steht in keiner Datei, sondern in den Git-Tags `v<major>.<minor>.<patch>`:
// Die CI setzt den Tag, wenn ein Release angestoßen wird (siehe docs/release.md).
//
//   node scripts/version.ts        Version dieses Checkouts: genau auf einem Tag `0.3.1`, sonst `0.3.1+4.gabc1234`
//   node scripts/version.ts next   Version des nächsten Releases (nur in der CI, braucht gh und alle Tags)
//   node scripts/version.ts properties 1.2.3   Inhalt von apps/android/version.properties (scripts/fdroid-tag.sh)
//
// Die Datei läuft ohne Build unter Node 24 (Typen werden entfernt) und wird von apps/web/vite.config.ts importiert.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export type Level = 'major' | 'minor' | 'patch';

const TAG_GLOB = 'v[0-9]*.[0-9]*.[0-9]*';
const TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const RANK: Record<Level, number> = { patch: 0, minor: 1, major: 2 };

/** Pull-Request-Labels, aus denen die Stufe folgt. `breaking` hebt die Hauptversion, `enhancement` die Nebenversion. */
export const LEVEL_LABELS: Record<string, Level> = { breaking: 'major', enhancement: 'minor' };

/** Höchste Stufe aller Labels; ohne passendes Label bleibt es bei einer Fehlerkorrektur (patch). */
export function levelFromLabels(labels: string[]): Level {
  let level: Level = 'patch';
  for (const label of labels) {
    const l = LEVEL_LABELS[label];
    if (l && RANK[l] > RANK[level]) level = l;
  }
  return level;
}

/** Nächste Version nach `current` (`1.2.3`); ohne bisherige Version beginnt es bei 1.1.0. */
export function bump(current: string | null, level: Level): string {
  if (!current) return '1.1.0';
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(current);
  if (!m) throw new Error(`Keine Version: ${current}`);
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Inhalt von `apps/android/version.properties`, aus der F-Droid Version und versionCode liest. Der versionCode folgt
 * derselben Regel wie in apps/android/android/app/build.gradle (docs/release.md).
 */
export function versionProperties(version: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`Keine Version: ${version}`);
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (minor > 99 || patch > 99) throw new Error(`Minor und Patch dürfen nicht über 99 liegen: ${version}`);
  return `versionName=${version}\nversionCode=${major * 10000 + minor * 100 + patch}\n`;
}

/** Aus der Ausgabe von `git describe --long [--dirty]` die Anzeige-Version machen. */
export function fromDescribe(describe: string): string {
  const m = /^v(\d+\.\d+\.\d+)-(\d+)-g([0-9a-f]+)(-dirty)?$/.exec(describe.trim());
  if (!m) return '0.0.0';
  const [, base, ahead, sha, dirty] = m;
  return ahead === '0' && !dirty ? base! : `${base}+${ahead}.g${sha}${dirty ? '.dirty' : ''}`;
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

/** Version dieses Checkouts. `APP_VERSION` hat Vorrang (Docker-Build und CI haben kein Git bzw. keine Tags). */
export function currentVersion(): string {
  if (process.env.APP_VERSION) return process.env.APP_VERSION;
  try {
    return fromDescribe(git('describe', '--tags', '--long', '--dirty', '--match', TAG_GLOB));
  } catch {
    // Kein Git oder noch kein Tag: kurzen Commit nennen, wenn möglich.
    try {
      return `0.0.0+g${git('rev-parse', '--short', 'HEAD')}`;
    } catch {
      return '0.0.0';
    }
  }
}

function labelsOfCommit(sha: string): string[] {
  const out = execFileSync(
    'gh',
    ['api', `repos/${process.env.GITHUB_REPOSITORY}/commits/${sha}/pulls`, '--jq', '.[].labels[].name'],
    { encoding: 'utf8' },
  );
  return out.split('\n').filter(Boolean);
}

/**
 * Version des Releases für HEAD. Liegt schon ein Tag auf HEAD, bleibt es dabei (erneuter Lauf der CI).
 * Sonst zählt die höchste Stufe über alle Pull Requests seit dem letzten Tag, damit nichts verloren geht,
 * wenn die CI für einen Zwischenstand übersprungen wurde oder fehlschlug. `BUMP` erzwingt eine Stufe.
 */
export function nextVersion(): string {
  const onHead = git('tag', '--points-at', 'HEAD', '--list', TAG_GLOB).split('\n').find((t) => TAG.test(t));
  if (onHead) return onHead.slice(1);

  let last: string | null = null;
  try {
    last = git('describe', '--tags', '--abbrev=0', '--match', TAG_GLOB).slice(1);
  } catch {
    return bump(null, 'patch');
  }
  const forced = process.env.BUMP;
  if (forced) {
    if (!(forced in RANK)) throw new Error(`BUMP muss major, minor oder patch sein, nicht ${forced}`);
    return bump(last, forced as Level);
  }
  const labels = git('rev-list', `v${last}..HEAD`).split('\n').filter(Boolean).flatMap(labelsOfCommit);
  return bump(last, levelFromLabels(labels));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, argument = ''] = process.argv.slice(2);
  if (command === 'properties') process.stdout.write(versionProperties(argument));
  else console.log(command === 'next' ? nextVersion() : currentVersion());
}
