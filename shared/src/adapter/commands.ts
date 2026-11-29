/** A command or skill the CLI offers in its own prompt, as reported by the CLI itself. */
export interface CommandInfo {
  /** Name without any prefix. */
  name: string;
  /** Text typed to invoke it in this CLI, e.g. `/review ` or `$skill-creator `. */
  insert: string;
  description: string;
  argumentHint?: string;
  /** `cli`: native command; `skill`: user or project skill; `plugin`: skill shipped by a plugin; `luna`: command handled by Luna itself. */
  origin: 'cli' | 'skill' | 'plugin' | 'luna';
}
