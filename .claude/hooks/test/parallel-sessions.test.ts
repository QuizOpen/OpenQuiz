import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

/**
 * Der Hook über seine echte Schnittstelle: JSON auf stdin, Exit 2 heißt geblockt.
 * Gegen ein Wegwerf-Repo mit Hauptordner (auf main) und einem Worktree (auf feature/x).
 */

const HOOK = fileURLToPath(new URL('../parallel-sessions.mjs', import.meta.url));

// Im Pre-Commit-Hook setzt Git GIT_DIR, GIT_INDEX_FILE …; die würden die Befehle auf das echte Repo umlenken.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

let root: string;
let main: string;
let worktree: string;

function git(dir: string, ...args: string[]) {
  execFileSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], {
    env,
    stdio: 'ignore',
  });
}

function run(mode: 'guard' | 'session-start', input: unknown) {
  const r = spawnSync('node', [HOOK, mode], { input: JSON.stringify(input), encoding: 'utf8', env });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function bash(cwd: string, command: string) {
  return run('guard', { tool_name: 'Bash', tool_input: { command }, cwd }).code;
}

function edit(cwd: string, file_path: string) {
  return run('guard', { tool_name: 'Edit', tool_input: { file_path }, cwd }).code;
}

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'oq-hook-')));
  main = join(root, 'repo');
  worktree = join(root, 'repo', '.claude', 'worktrees', 'x');
  execFileSync('git', ['init', '-q', '-b', 'main', main], { env });
  writeFileSync(join(main, '.gitignore'), '.env\n.claude/worktrees/\n');
  writeFileSync(join(main, 'README.md'), 'hallo\n');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'start');
  git(main, 'worktree', 'add', '-q', '-b', 'feature/x', worktree);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('Dateien ändern', () => {
  test('im Hauptordner geblockt, auch für neue Dateien', () => {
    expect(edit(main, join(main, 'README.md'))).toBe(2);
    expect(edit(main, 'neu/datei.ts')).toBe(2);
  });

  test('ignorierte Dateien im Hauptordner gehen', () => {
    expect(edit(main, join(main, '.env'))).toBe(0);
  });

  test('im Worktree erlaubt, auch wenn die Session im Hauptordner steht', () => {
    expect(edit(worktree, 'README.md')).toBe(0);
    expect(edit(main, join(worktree, 'README.md'))).toBe(0);
  });
});

describe('Git im Hauptordner', () => {
  test.each(['git status', 'git log --oneline', 'git fetch origin', 'git stash list', 'git worktree list', 'git diff'])(
    'lesend erlaubt: %s',
    (cmd) => expect(bash(main, cmd)).toBe(0),
  );

  test.each([
    'git commit -m x',
    'git switch -c feature/y',
    'git checkout main',
    'git stash',
    'git stash push -u -m x',
    'git reset --hard',
    'git -c core.pager=cat pull',
    'FOO=1 git add .',
    'echo hi && git restore README.md',
    'ls; git clean -fd',
  ])('ändernd geblockt: %s', (cmd) => expect(bash(main, cmd)).toBe(2));

  test('aus dem Worktree heraus per -C geblockt', () => {
    expect(bash(worktree, `git -C ${main} switch main`)).toBe(2);
    expect(bash(worktree, `cd ${main} && git checkout main`)).toBe(2);
  });

  test('vom Hauptordner aus im Worktree erlaubt', () => {
    expect(bash(main, `cd ${worktree} && git commit -m x`)).toBe(0);
    expect(bash(main, `git -C "${worktree}" add .`)).toBe(0);
  });
});

describe('main ist geschützt', () => {
  test('auf einem Feature-Branch darf committet und gepusht werden', () => {
    expect(bash(worktree, 'git commit -m x')).toBe(0);
    expect(bash(worktree, 'git push -u origin feature/x')).toBe(0);
    expect(bash(worktree, 'git push')).toBe(0);
  });

  test.each([
    'git push origin main',
    'git push origin HEAD:main',
    'git push origin +feature/x:refs/heads/main',
    'git push --force origin feature/x:master',
  ])('Push nach main geblockt: %s', (cmd) => expect(bash(worktree, cmd)).toBe(2));

  test('ein Worktree auf main darf weder committen noch pushen', () => {
    const onMain = join(root, 'auf-main');
    git(main, 'worktree', 'add', '-q', '--detach', onMain);
    // main ist im Hauptordner ausgecheckt; ein zweiter Branch mit demselben Schutz tut es auch.
    git(onMain, 'switch', '-q', '-c', 'master');
    try {
      expect(bash(onMain, 'git commit -m x')).toBe(2);
      expect(bash(onMain, 'git push')).toBe(2);
      expect(bash(onMain, 'git push origin HEAD')).toBe(2);
    } finally {
      git(main, 'worktree', 'remove', '--force', onMain);
    }
  });
});

describe('Sessionstart', () => {
  test('im Hauptordner: Hinweis auf eigenen Worktree und die anderen Checkouts', () => {
    const { code, out } = run('session-start', { cwd: main });
    expect(code).toBe(0);
    expect(out).toContain(`im Hauptordner ${main} (Branch main)`);
    expect(out).toContain('scripts/feature.sh');
    expect(out).toContain('Andere Checkouts (nicht anfassen): x (feature/x)');
  });

  test('im Worktree: Branch, fehlende node_modules, Hauptordner als anderer Checkout', () => {
    const { out } = run('session-start', { cwd: worktree });
    expect(out).toContain(`im Worktree ${worktree} auf Branch feature/x`);
    expect(out).toContain('node_modules fehlt');
    expect(out).toContain('repo (main)');
  });

  test('ein von Claude Code angelegter Branch soll umbenannt werden', () => {
    expect(run('session-start', { cwd: worktree }).out).not.toContain('git branch -m');
    const app = join(root, 'repo', '.claude', 'worktrees', 'app');
    git(main, 'worktree', 'add', '-q', '-b', 'claude/app-1a2b3c', app);
    try {
      expect(run('session-start', { cwd: app }).out).toContain('`git branch -m feature/<name>`');
    } finally {
      git(main, 'worktree', 'remove', '--force', app);
    }
  });
});

test('kaputte Eingabe blockt nichts', () => {
  const r = spawnSync('node', [HOOK, 'guard'], { input: 'kein json', encoding: 'utf8', env });
  expect(r.status).toBe(0);
  expect(r.stderr).toContain('übersprungen');
});
