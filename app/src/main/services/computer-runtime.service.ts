/** A child process that answers one JSON line per request line (the PowerShell runtime). */
export interface RuntimeProcess {
  write(line: string): void;
  onLine(listener: (line: string) => void): void;
  onExit(listener: () => void): void;
  kill(): void;
}

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Talks to the native runtime that sees and drives the desktop. The process starts on the first
 * request and is restarted if it dies; stopping it fails every request still waiting.
 */
export class ComputerRuntime {
  private proc: RuntimeProcess | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  constructor(private readonly spawn: () => RuntimeProcess) {}

  request(cmd: string, args: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<unknown> {
    const proc = this.ensure();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('The desktop did not answer in time.'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      proc.write(JSON.stringify({ id, cmd, ...args }));
    });
  }

  /** Ends the runtime and fails what is still in flight. */
  stop(): void {
    const proc = this.proc;
    this.proc = null;
    proc?.kill();
    this.failAll(new Error('Computer control was stopped.'));
  }

  private ensure(): RuntimeProcess {
    if (this.proc) return this.proc;
    const proc = this.spawn();
    this.proc = proc;
    proc.onLine((line) => this.answer(line));
    proc.onExit(() => {
      if (this.proc === proc) this.proc = null;
      this.failAll(new Error('The desktop runtime closed unexpectedly.'));
    });
    return proc;
  }

  private answer(line: string): void {
    let reply: { id?: unknown; ok?: unknown; result?: unknown; error?: unknown };
    try {
      reply = JSON.parse(line) as typeof reply;
    } catch {
      return;
    }
    if (typeof reply.id !== 'number') return;
    const waiting = this.pending.get(reply.id);
    if (!waiting) return;
    this.pending.delete(reply.id);
    clearTimeout(waiting.timer);
    if (reply.ok === true) waiting.resolve(reply.result);
    else waiting.reject(new Error(typeof reply.error === 'string' ? reply.error : 'Failed.'));
  }

  private failAll(error: Error): void {
    for (const waiting of this.pending.values()) {
      clearTimeout(waiting.timer);
      waiting.reject(error);
    }
    this.pending.clear();
  }
}
