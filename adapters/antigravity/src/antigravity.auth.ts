import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import type { AuthState } from '@luna/shared';

/** ACP error code the Antigravity server uses when no login is available. */
const AUTH_REQUIRED = -32000;
const PROBE_TIMEOUT_MS = 15_000;

/** Maps the reply to `session/new` onto a login state. Credentials are never read. */
export function classifySessionNew(message: Record<string, unknown>): AuthState {
  if (message.result !== undefined) return 'logged-in';
  const error = message.error as { code?: unknown } | undefined;
  return error?.code === AUTH_REQUIRED ? 'logged-out' : 'unknown';
}

/**
 * Starts `agy acp` just long enough to see whether it accepts a new session.
 * Nothing the CLI prints is kept or logged.
 */
export function probeAuth(executablePath: string): Promise<AuthState> {
  return new Promise((resolve) => {
    const child = spawn(executablePath, ['acp'], {
      cwd: tmpdir(),
      windowsHide: true,
      stdio: 'pipe',
    });
    let settled = false;
    const done = (state: AuthState): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      resolve(state);
    };
    const timer = setTimeout(() => done('unknown'), PROBE_TIMEOUT_MS);
    const write = (message: Record<string, unknown>): void => {
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
    };
    child.stderr.resume();
    child.stdin.on('error', () => done('unknown'));
    child.on('error', () => done('unknown'));
    child.on('exit', () => done('unknown'));
    createInterface({ input: child.stdout }).on('line', (line) => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return;
      }
      if (message.id === 1) {
        if (message.error) return done('unknown');
        write({ id: 2, method: 'session/new', params: { cwd: tmpdir(), mcpServers: [] } });
      } else if (message.id === 2) {
        done(classifySessionNew(message));
      }
    });
    write({
      id: 1,
      method: 'initialize',
      params: { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: 'luna' } },
    });
  });
}
