import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import type {
  GitActionResult,
  GitBranch,
  GitChange,
  GitDiffResult,
  GitStatusResult,
  GitWorktree,
} from '@luna/shared';

/** Diffs longer than this are not drawn unless the user asks for it. */
export const LARGE_DIFF_LINES = 2000;
const MAX_BUFFER = 64 * 1024 * 1024;

interface RunResult {
  stdout: string;
  stderr: string;
  /** Exit code; 0 on success, null when git could not start. */
  code: number | null;
  missing: boolean;
}

/** Runs `git` from the user's PATH. Never touches credentials; no command here uses the network. */
function run(cwd: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(
      'git',
      args,
      {
        cwd,
        maxBuffer: MAX_BUFFER,
        windowsHide: true,
        env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
      },
      (error, stdout, stderr) => {
        const err = error as (NodeJS.ErrnoException & { code?: number | string }) | null;
        if (!err) return resolve({ stdout, stderr, code: 0, missing: false });
        if (err.code === 'ENOENT') return resolve({ stdout, stderr, code: null, missing: true });
        resolve({
          stdout,
          stderr,
          code: typeof err.code === 'number' ? err.code : 1,
          missing: false,
        });
      },
    );
  });
}

/** Parses `git status --porcelain=v2 --branch -z`. Exported for tests. */
export function parseStatus(output: string): {
  branch: string | null;
  head: string | null;
  upstream: string | null;
  changes: GitChange[];
} {
  let branch: string | null = null;
  let head: string | null = null;
  let upstream: string | null = null;
  const changes: GitChange[] = [];
  const parts = output.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const line = parts[i];
    if (!line) continue;
    if (line.startsWith('# branch.oid ')) {
      const oid = line.slice('# branch.oid '.length);
      head = oid === '(initial)' ? null : oid.slice(0, 7);
    } else if (line.startsWith('# branch.head ')) {
      const name = line.slice('# branch.head '.length);
      branch = name === '(detached)' ? null : name;
    } else if (line.startsWith('# branch.upstream ')) {
      upstream = line.slice('# branch.upstream '.length);
    } else if (line.startsWith('1 ')) {
      const f = line.split(' ');
      changes.push({ path: f.slice(8).join(' '), status: short(f[1]), added: null, removed: null });
    } else if (line.startsWith('2 ')) {
      const f = line.split(' ');
      changes.push({ path: f.slice(9).join(' '), status: short(f[1]), added: null, removed: null });
      i++; // the original path of a rename follows as its own entry
    } else if (line.startsWith('u ')) {
      const f = line.split(' ');
      changes.push({ path: f.slice(10).join(' '), status: 'C', added: null, removed: null });
    } else if (line.startsWith('? ')) {
      changes.push({ path: line.slice(2), status: '?', added: null, removed: null });
    }
  }
  return { branch, head, upstream, changes };
}

function short(xy: string): GitChange['status'] {
  if (xy.includes('D')) return 'D';
  if (xy.includes('A')) return 'A';
  return 'M';
}

/** Parses `git diff --numstat -z`; returns counts by path (null for binary files). */
export function parseNumstat(output: string): Map<string, [number | null, number | null]> {
  const map = new Map<string, [number | null, number | null]>();
  const parts = output.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const m = /^(\d+|-)\t(\d+|-)\t(.*)$/.exec(parts[i]);
    if (!m) continue;
    let file = m[3];
    if (!file) {
      file = parts[i + 2] ?? ''; // rename: empty path, then old and new path
      i += 2;
    }
    map.set(file, [m[1] === '-' ? null : Number(m[1]), m[2] === '-' ? null : Number(m[2])]);
  }
  return map;
}

/** Parses `git worktree list --porcelain`. Exported for tests. */
export function parseWorktrees(output: string): { path: string; branch: string | null }[] {
  return output
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      const path = lines.find((l) => l.startsWith('worktree '))?.slice(9) ?? '';
      const ref = lines.find((l) => l.startsWith('branch '))?.slice(7) ?? null;
      return { path, branch: ref ? ref.replace(/^refs\/heads\//, '') : null };
    })
    .filter((w) => w.path);
}

const failed = (message: string): GitActionResult => ({ ok: false, reason: 'failed', message });
const first = (text: string): string => text.trim().split('\n')[0] ?? '';

export class GitService {
  async status(root: string): Promise<GitStatusResult> {
    const res = await run(root, ['status', '--porcelain=v2', '--branch', '-z', '--', '.']);
    if (res.missing) return { state: 'no-git' };
    if (res.code !== 0) {
      if (/not a git repository/i.test(res.stderr)) return { state: 'no-repo' };
      throw new Error(first(res.stderr) || 'git status failed');
    }
    const parsed = parseStatus(res.stdout);
    // Git reports paths from the repository root; the session may live in a subfolder.
    const prefix = (await run(root, ['rev-parse', '--show-prefix'])).stdout.trim();
    if (prefix) {
      parsed.changes = parsed.changes
        .filter((c) => c.path.startsWith(prefix))
        .map((c) => ({ ...c, path: c.path.slice(prefix.length) }));
    }
    if (parsed.head) {
      const stat = await run(root, ['diff', 'HEAD', '--numstat', '-z', '--relative']);
      if (stat.code === 0) {
        const counts = parseNumstat(stat.stdout);
        for (const c of parsed.changes) {
          const n = counts.get(c.path);
          if (n) [c.added, c.removed] = n;
        }
      }
    }
    const gitDir = (await run(root, ['rev-parse', '--git-path', 'MERGE_HEAD'])).stdout.trim();
    const merging = gitDir ? await exists(root, gitDir) : false;
    return { state: 'ok', ...parsed, merging };
  }

  async branches(root: string): Promise<GitBranch[]> {
    const res = await run(root, [
      'for-each-ref',
      '--sort=-committerdate',
      '--format=%(HEAD)\t%(refname:short)\t%(committerdate:unix)',
      'refs/heads',
    ]);
    if (res.code !== 0) throw new Error(first(res.stderr) || 'git branch failed');
    return res.stdout
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [mark, name, when] = line.split('\t');
        return { name, current: mark === '*', when: Number(when) || 0 };
      });
  }

  async switchBranch(root: string, name: string): Promise<GitActionResult> {
    if (!(await validName(root, name))) {
      return { ok: false, reason: 'invalid', message: 'Not a valid branch name.' };
    }
    const res = await run(root, ['switch', name, '--']);
    if (res.code === 0) return { ok: true };
    if (/would be overwritten/i.test(res.stderr)) {
      const files = res.stderr
        .split('\n')
        .filter((l) => l.startsWith('\t'))
        .map((l) => l.trim());
      return { ok: false, reason: 'would-overwrite', files };
    }
    return failed(first(res.stderr));
  }

  async createBranch(root: string, name: string): Promise<GitActionResult> {
    if (!(await validName(root, name))) {
      return { ok: false, reason: 'invalid', message: 'Not a valid branch name.' };
    }
    const res = await run(root, ['switch', '-c', name]);
    if (res.code === 0) return { ok: true };
    if (/already exists/i.test(res.stderr)) {
      return { ok: false, reason: 'exists', message: `A branch named ${name} already exists.` };
    }
    return failed(first(res.stderr));
  }

  async worktrees(root: string): Promise<GitWorktree[]> {
    const res = await run(root, ['worktree', 'list', '--porcelain']);
    if (res.code !== 0) throw new Error(first(res.stderr) || 'git worktree failed');
    const top = (await run(root, ['rev-parse', '--show-toplevel'])).stdout.trim();
    const list = parseWorktrees(res.stdout);
    return Promise.all(
      list.map(async (w) => {
        const st = await run(w.path, ['status', '--porcelain']);
        const changed = st.code === 0 ? st.stdout.split('\n').filter(Boolean).length : 0;
        return { ...w, current: samePath(w.path, top), changed };
      }),
    );
  }

  async addWorktree(root: string, path: string, branch: string): Promise<GitActionResult> {
    if (!(await validName(root, branch))) {
      return { ok: false, reason: 'invalid', message: 'Not a valid branch name.' };
    }
    const res = await run(root, ['worktree', 'add', '-b', branch, '--', path]);
    if (res.code === 0) return { ok: true };
    if (/already exists/i.test(res.stderr)) {
      return { ok: false, reason: 'exists', message: first(res.stderr) };
    }
    return failed(first(res.stderr));
  }

  async removeWorktree(root: string, path: string, force: boolean): Promise<GitActionResult> {
    const res = await run(root, ['worktree', 'remove', ...(force ? ['--force'] : []), '--', path]);
    if (res.code === 0) return { ok: true };
    if (/contains modified or untracked files/i.test(res.stderr)) {
      return { ok: false, reason: 'dirty', message: first(res.stderr) };
    }
    return failed(first(res.stderr));
  }

  async init(root: string): Promise<GitActionResult> {
    const res = await run(root, ['init']);
    return res.code === 0 ? { ok: true } : failed(first(res.stderr));
  }

  async diff(root: string, file: string, force = false): Promise<GitDiffResult> {
    const tracked = await run(root, ['ls-files', '--error-unmatch', '--', file]);
    const res =
      tracked.code === 0
        ? await run(root, ['diff', 'HEAD', '--no-color', '--', file])
        : await run(root, ['diff', '--no-index', '--no-color', '--', nullDevice(), file]);
    // `--no-index` exits 1 when the files differ; only a missing output means failure.
    if (res.code !== 0 && !res.stdout) throw new Error(first(res.stderr) || 'git diff failed');
    if (!res.stdout) return { kind: 'empty' };
    if (/^Binary files /m.test(res.stdout)) return { kind: 'binary' };
    const lines = res.stdout.split('\n').length;
    if (lines > LARGE_DIFF_LINES && !force) return { kind: 'large', lines };
    return { kind: 'text', patch: res.stdout };
  }
}

const nullDevice = (): string => (process.platform === 'win32' ? 'NUL' : '/dev/null');

async function validName(root: string, name: string): Promise<boolean> {
  if (!name || name.startsWith('-')) return false;
  return (await run(root, ['check-ref-format', '--branch', name])).code === 0;
}

async function exists(root: string, rel: string): Promise<boolean> {
  return fs.access(resolvePath(root, rel)).then(
    () => true,
    () => false,
  );
}

function samePath(a: string, b: string): boolean {
  const n = (p: string): string => p.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
  return n(a) === n(b);
}
