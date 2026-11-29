import { spawn } from 'node:child_process';
import type { UsageInfo, UsageWindow } from '@luna/shared';

const TIMEOUT_MS = 30_000;

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : {};

/**
 * Reads the quota groups out of the JSON `agy -p /usage` prints. The CLI reports the
 * share that is left; the panel shows the share that was used.
 */
export function parseUsage(stdout: string): UsageInfo | null {
  let reply: JsonObject;
  try {
    reply = object(JSON.parse(stdout));
  } catch {
    return null;
  }
  const command = object(reply.command);
  if (reply.status !== 'SUCCESS' || command.name !== 'usage') return null;
  const groups = Array.isArray(object(command.data).groups) ? object(command.data).groups : [];
  const windows: UsageWindow[] = [];
  for (const rawGroup of groups as unknown[]) {
    const group = object(rawGroup);
    // The panel lists the 5-hour window first, then the weekly one.
    const buckets = (Array.isArray(group.buckets) ? [...(group.buckets as unknown[])] : []).sort(
      (a, b) => Number(object(b).window === '5h') - Number(object(a).window === '5h'),
    );
    for (const rawBucket of buckets) {
      const bucket = object(rawBucket);
      const id =
        bucket.window === '5h' ? 'five_hour' : bucket.window === 'weekly' ? 'weekly' : null;
      const left = bucket.remaining_fraction;
      if (!id || typeof left !== 'number' || !Number.isFinite(left) || bucket.disabled === true)
        continue;
      const reset = typeof bucket.reset_time === 'string' ? Date.parse(bucket.reset_time) : NaN;
      windows.push({
        id,
        ...(typeof group.name === 'string' && { group: group.name }),
        usedPercent: Math.min(100, Math.max(0, Math.round((1 - left) * 100))),
        // A full window reports the epoch as its reset time.
        resetsAt: Number.isFinite(reset) && reset > 0 ? reset : null,
      });
    }
  }
  return windows.length > 0 ? { windows } : null;
}

/** Runs `agy -p /usage`, which prints the plan quota without starting a turn. */
export function readUsage(executablePath: string, cwd: string): Promise<UsageInfo | null> {
  return new Promise((resolve) => {
    const child = spawn(
      executablePath,
      ['-p', '/usage', '--output-format', 'json', '--print-timeout', '20s'],
      {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' },
      },
    );
    let stdout = '';
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve(parseUsage(stdout));
    });
  });
}
