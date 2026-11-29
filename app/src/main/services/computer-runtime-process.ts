import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { RuntimeProcess } from './computer-runtime.service';

/** Starts the PowerShell runtime from a script file and speaks to it one JSON line at a time. */
export function spawnPowerShellRuntime(scriptPath: string): RuntimeProcess {
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  const lines = createInterface({ input: child.stdout });
  child.stdin.on('error', () => undefined);
  return {
    write: (line) => child.stdin.write(`${line}\n`),
    onLine: (listener) => lines.on('line', listener),
    onExit: (listener) => child.on('exit', () => listener()),
    kill: () => {
      child.kill();
    },
  };
}
