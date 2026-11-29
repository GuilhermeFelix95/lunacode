import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitService, parseNumstat, parseStatus, parseWorktrees } from './git.service';

describe('parsers', () => {
  it('parses porcelain v2 status', () => {
    const out = [
      '# branch.oid 1234567890abcdef',
      '# branch.head main',
      '# branch.upstream origin/main',
      '1 .M N... 100644 100644 100644 aaa bbb src/a b.ts',
      '1 A. N... 000000 100644 100644 000 bbb new.ts',
      '2 R. N... 100644 100644 100644 aaa bbb R100 moved.ts',
      'old.ts',
      'u UU N... 100644 100644 100644 100644 a b c conflict.ts',
      '? notes.md',
      '',
    ].join('\0');
    const r = parseStatus(out);
    expect(r.branch).toBe('main');
    expect(r.head).toBe('1234567');
    expect(r.upstream).toBe('origin/main');
    expect(r.changes.map((c) => [c.status, c.path])).toEqual([
      ['M', 'src/a b.ts'],
      ['A', 'new.ts'],
      ['M', 'moved.ts'],
      ['C', 'conflict.ts'],
      ['?', 'notes.md'],
    ]);
  });

  it('reads a detached HEAD and no commits', () => {
    expect(parseStatus('# branch.oid (initial)\0# branch.head (detached)\0')).toMatchObject({
      branch: null,
      head: null,
    });
  });

  it('parses numstat with binary files', () => {
    const m = parseNumstat('4\t1\ta.ts\0-\t-\tlogo.png\0');
    expect(m.get('a.ts')).toEqual([4, 1]);
    expect(m.get('logo.png')).toEqual([null, null]);
  });

  it('parses worktrees', () => {
    const out =
      'worktree /r\nHEAD abc\nbranch refs/heads/main\n\nworktree /r2\nHEAD def\ndetached\n';
    expect(parseWorktrees(out)).toEqual([
      { path: '/r', branch: 'main' },
      { path: '/r2', branch: null },
    ]);
  });
});

describe('GitService (real git)', () => {
  let dir: string;
  const git = new GitService();
  const sh = (...args: string[]): string =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'luna-git-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function repo(): void {
    sh('init', '-b', 'main');
    sh('config', 'user.email', 't@t');
    sh('config', 'user.name', 't');
    writeFileSync(path.join(dir, 'a.txt'), 'one\n');
    sh('add', '.');
    sh('commit', '-m', 'first');
  }

  it('says no-repo, then initialises', async () => {
    expect(await git.status(dir)).toEqual({ state: 'no-repo' });
    expect(await git.init(dir)).toEqual({ ok: true });
    expect(await git.status(dir)).toMatchObject({ state: 'ok', head: null });
  });

  it('lists changes with counts and diffs them', async () => {
    repo();
    writeFileSync(path.join(dir, 'a.txt'), 'one\ntwo\n');
    writeFileSync(path.join(dir, 'new.txt'), 'x\n');
    const st = await git.status(dir);
    if (st.state !== 'ok') throw new Error('expected ok');
    expect(st.branch).toBe('main');
    expect(st.changes).toContainEqual({ path: 'a.txt', status: 'M', added: 1, removed: 0 });
    expect(st.changes).toContainEqual({ path: 'new.txt', status: '?', added: null, removed: null });
    const d = await git.diff(dir, 'a.txt');
    expect(d.kind === 'text' && d.patch).toContain('+two');
    const n = await git.diff(dir, 'new.txt');
    expect(n.kind === 'text' && n.patch).toContain('+x');
  });

  it('reports paths relative to a subfolder and only inside it', async () => {
    repo();
    mkdirSync(path.join(dir, 'sub'));
    writeFileSync(path.join(dir, 'sub', 'b.txt'), 'x\n');
    sh('add', '.');
    sh('commit', '-m', 'sub');
    writeFileSync(path.join(dir, 'sub', 'b.txt'), 'x\ny\n');
    writeFileSync(path.join(dir, 'sub', 'new.txt'), 'n\n');
    writeFileSync(path.join(dir, 'a.txt'), 'one\nout\n');
    const st = await git.status(path.join(dir, 'sub'));
    if (st.state !== 'ok') throw new Error('expected ok');
    expect(st.changes).toHaveLength(2);
    expect(st.changes).toContainEqual({ path: 'b.txt', status: 'M', added: 1, removed: 0 });
    expect(st.changes).toContainEqual({ path: 'new.txt', status: '?', added: null, removed: null });
    const d = await git.diff(path.join(dir, 'sub'), 'b.txt');
    expect(d.kind === 'text' && d.patch).toContain('+y');
  });

  it('creates and switches branches, and rejects bad names', async () => {
    repo();
    expect(await git.createBranch(dir, 'feat/x')).toEqual({ ok: true });
    expect((await git.branches(dir)).find((b) => b.current)?.name).toBe('feat/x');
    expect(await git.createBranch(dir, 'main')).toMatchObject({ ok: false, reason: 'exists' });
    expect(await git.createBranch(dir, 'bad name')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await git.createBranch(dir, '--force')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await git.switchBranch(dir, 'main')).toEqual({ ok: true });
  });

  it('refuses a switch that would overwrite changes', async () => {
    repo();
    sh('switch', '-c', 'other');
    writeFileSync(path.join(dir, 'a.txt'), 'other\n');
    sh('commit', '-am', 'other');
    sh('switch', 'main');
    writeFileSync(path.join(dir, 'a.txt'), 'mine\n');
    const r = await git.switchBranch(dir, 'other');
    expect(r).toMatchObject({ ok: false, reason: 'would-overwrite', files: ['a.txt'] });
  });

  it('adds and removes a worktree', async () => {
    repo();
    const wt = path.join(dir, '..', path.basename(dir) + '-wt');
    expect(await git.addWorktree(dir, wt, 'wt-branch')).toEqual({ ok: true });
    const list = await git.worktrees(dir);
    expect(list).toHaveLength(2);
    expect(list.filter((w) => w.current)).toHaveLength(1);
    writeFileSync(path.join(wt, 'dirty.txt'), 'x');
    expect(await git.removeWorktree(dir, wt, false)).toMatchObject({ reason: 'dirty' });
    expect(await git.removeWorktree(dir, wt, true)).toEqual({ ok: true });
  });
});
