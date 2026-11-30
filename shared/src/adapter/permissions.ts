/** A permission/approval mode exactly as the CLI offers it. */
export interface PermissionModeInfo {
  /** The CLI's own identifier, passed back verbatim (e.g. "acceptEdits"). */
  id: string;
  label: string;
  description?: string;
  /** True when the mode lets the CLI act without asking; the UI must make this explicit. */
  skipsApproval: boolean;
}

export interface PermissionRequest {
  /** Unique within the session; echo it in `respondToPermission`. */
  id: string;
  toolName: string;
  input: Record<string, unknown>;
  /** Id of the `tool_call` this request is about, when the CLI says which one. */
  toolCallId?: string;
  /** Human-readable prompt from the CLI, when it provides one. */
  title?: string;
  /** True when the CLI offered a rule that makes this approval permanent. */
  canAlwaysAllow: boolean;
}

export type PermissionDecision =
  | {
      behavior: 'allow';
      alwaysAllow?: boolean;
      answers?: Record<string, string>;
      answerLists?: Record<string, string[]>;
    }
  | { behavior: 'deny'; message?: string };
