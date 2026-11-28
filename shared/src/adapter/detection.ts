export type AuthState = 'logged-in' | 'logged-out' | 'unknown';

export type CliDetection =
  | { status: 'not-installed' }
  | { status: 'installed'; executablePath: string; version: string | null; auth: AuthState };
