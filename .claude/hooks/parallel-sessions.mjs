#!/usr/bin/env node
// Hält parallele Claude-Sessions auseinander: jede Aufgabe mit Änderungen läuft in einem eigenen
// Worktree auf eigenem Branch (scripts/feature.sh), der Hauptordner des Repos gehört keiner Session.
// Hintergrund und Bedienung: docs/dev.md, Abschnitt „Parallel arbeiten“.
//
//   node parallel-sessions.mjs session-start   SessionStart: sagt der Session, wo sie steht
//   node parallel-sessions.mjs guard           PreToolUse (Bash, Edit, Write …): blockt mit Exit 2
//
// Fehler im Hook selbst blocken nichts (Exit 0), damit ein kaputter Hook keine Session lahmlegt.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

const PROTECTED = new Set(['main', 'master']);
// Im Hauptordner verboten, weil sie Branch, Index, Stash oder versionierte Dateien aller dort laufenden Sessions ändern.
const MAIN_CHECKOUT_BLOCKED = new Set([
  'add', 'am', 'apply', 'checkout', 'cherry-pick', 'clean', 'commit', 'merge', 'mv', 'pull',
  'rebase', 'reset', 'restore', 'revert', 'rm', 'stash', 'switch',
]);
const NEW_WORKTREE =
  'Für diese Aufgabe einen eigenen Worktree anlegen: `scripts/feature.sh feature/<name>` (oder fix/, refactor/, docs/, chore/), ' +
  'dann EnterWorktree mit dem ausgegebenen Pfad. Siehe docs/dev.md, „Parallel arbeiten“.';

function git(dir, ...args) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Checkout (Hauptordner oder Worktree), in dem `path` liegt; null außerhalb eines Repos. */
function checkoutOf(path) {
  let dir = path;
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  const out = git(dir, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir');
  if (!out) return null;
  const [top, gitDir, commonDir] = out.split('\n');
  return { top, isMain: gitDir === commonDir, branch: git(dir, 'branch', '--show-current') ?? '' };
}

function block(reason) {
  process.stderr.write(reason + '\n');
  process.exit(2);
}

// --- SessionStart --------------------------------------------------------------------------------

function sessionStart({ cwd }) {
  const here = checkoutOf(cwd);
  if (!here) return;
  const lines = [];
  if (here.isMain) {
    lines.push(
      `Diese Session läuft im Hauptordner ${here.top} (Branch ${here.branch || 'losgelöst'}). ` +
        'Den teilen sich alle Sessions, darum ändert hier keine Session Dateien, Branch, Index oder Stash; ein Hook blockt das. ' +
        'Lesen, Fragen beantworten und git fetch gehen hier. Sobald die Aufgabe Änderungen braucht: ' +
        NEW_WORKTREE,
    );
  } else {
    lines.push(
      `Diese Session arbeitet im Worktree ${here.top} auf Branch ${here.branch || 'losgelöst'}. ` +
        'Änderungen nur hier; Hauptordner und andere Worktrees gehören anderen Sessions. ' +
        'Eigene Ports und Datenbank: scripts/dev.sh start richtet sie beim ersten Start ein.',
    );
    if (PROTECTED.has(here.branch)) lines.push('Der Worktree steht auf main: vor der ersten Änderung `git switch -c feature/<name>`.');
    if (here.branch.startsWith('claude/')) {
      lines.push(
        'Den Branch hat Claude Code angelegt. Vor dem ersten Push nach Art der Aufgabe umbenennen, wie scripts/feature.sh es vorgibt: ' +
          '`git branch -m feature/<name>` (oder fix/, refactor/, docs/, chore/).',
      );
    }
    if (!existsSync(resolve(here.top, 'node_modules'))) lines.push('node_modules fehlt: zuerst `npm ci`.');
  }
  const others = (git(here.top, 'worktree', 'list', '--porcelain') ?? '')
    .split('\n\n')
    .map((block) => ({
      path: block.match(/^worktree (.+)$/m)?.[1],
      branch: block.match(/^branch refs\/heads\/(.+)$/m)?.[1] ?? 'losgelöst',
    }))
    .filter((wt) => wt.path && wt.path !== here.top);
  if (others.length) lines.push('Andere Checkouts (nicht anfassen): ' + others.map((wt) => `${basename(wt.path)} (${wt.branch})`).join(', '));
  process.stdout.write(lines.join('\n') + '\n');
}

// --- PreToolUse ----------------------------------------------------------------------------------

function guardFile(cwd, file) {
  if (!file) return;
  const abs = resolve(cwd, file);
  const co = checkoutOf(dirname(abs));
  if (!co?.isMain) return;
  // Nicht versionierte Dateien (.env, .logs/ …) stören niemanden.
  try {
    execFileSync('git', ['-C', co.top, 'check-ignore', '-q', abs], { stdio: 'ignore' });
    return;
  } catch {}
  block(`${abs} liegt im Hauptordner ${co.top}, den sich alle Sessions teilen. ${NEW_WORKTREE}`);
}

/** Zerlegt eine Shell-Zeile grob in Befehle (an && || ; | und Zeilenumbrüchen) und diese in Wörter. */
function splitCommands(line) {
  const commands = [];
  let words = [];
  let word = null;
  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'" || c === '"') {
      const close = line.indexOf(c, i + 1);
      const end = close === -1 ? line.length : close;
      word = (word ?? '') + line.slice(i + 1, end);
      i = end;
    } else if (c === '\\' && i + 1 < line.length) {
      word = (word ?? '') + line[++i];
    } else if (c === ' ' || c === '\t') {
      endWord();
    } else if (c === ';' || c === '\n' || c === '|' || c === '&' || c === '(' || c === ')') {
      endCommand();
    } else {
      word = (word ?? '') + c;
    }
  }
  endCommand();
  return commands;
}

function guardBash(cwd, command) {
  let dir = cwd;
  for (let words of splitCommands(command ?? '')) {
    while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words = words.slice(1);
    if (words[0] === 'cd') {
      if (words[1] && words[1] !== '-') dir = resolve(dir, words[1].replace(/^~(?=\/|$)/, process.env.HOME ?? '~'));
      continue;
    }
    if (words[0] !== 'git') continue;
    let gitDir = dir;
    let i = 1;
    for (; i < words.length && words[i].startsWith('-'); i++) {
      if (words[i] === '-C') gitDir = resolve(gitDir, words[++i] ?? '.');
      else if (words[i] === '-c') i++;
    }
    const sub = words[i];
    const args = words.slice(i + 1);
    const co = checkoutOf(gitDir);
    if (!co || !sub) continue;

    const readOnlyStash = sub === 'stash' && ['list', 'show'].includes(args[0]);
    if (co.isMain && MAIN_CHECKOUT_BLOCKED.has(sub) && !readOnlyStash) {
      block(`\`git ${sub}\` im Hauptordner ${co.top} träfe alle Sessions, die dort laufen. ${NEW_WORKTREE}`);
    }
    if (sub === 'commit' && PROTECTED.has(co.branch)) {
      block(`Auf ${co.branch} wird nicht committet. Erst einen eigenen Branch anlegen: git switch -c feature/<name>`);
    }
    if (sub === 'push') {
      const positional = args.filter((a) => !a.startsWith('-'));
      const targets = positional.slice(1).map((spec) => spec.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, ''));
      const target = targets.find((t) => PROTECTED.has(t) || (t === 'HEAD' && PROTECTED.has(co.branch)));
      if (target || (targets.length === 0 && PROTECTED.has(co.branch))) {
        block('Nach main wird nicht direkt gepusht. Den Feature-Branch pushen und einen Pull Request öffnen.');
      }
    }
  }
}

function guard(input) {
  const { tool_name: tool, tool_input: params = {}, cwd } = input;
  if (tool === 'Bash') guardBash(cwd, params.command);
  else guardFile(cwd, params.file_path ?? params.notebook_path);
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (process.argv[2] === 'session-start') sessionStart(input);
  else if (process.argv[2] === 'guard') guard(input);
} catch (err) {
  process.stderr.write(`parallel-sessions-Hook übersprungen: ${err.message}\n`);
}
