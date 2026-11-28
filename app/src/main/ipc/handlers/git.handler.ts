import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerGitHandlers({ git }: IpcServices, trusted: TrustedOrigins): void {
  handle(IpcChannel.GitStatus, trusted, (r) => git.status(r.root));
  handle(IpcChannel.GitBranches, trusted, (r) => git.branches(r.root));
  handle(IpcChannel.GitSwitch, trusted, (r) => git.switchBranch(r.root, r.name));
  handle(IpcChannel.GitCreateBranch, trusted, (r) => git.createBranch(r.root, r.name));
  handle(IpcChannel.GitWorktrees, trusted, (r) => git.worktrees(r.root));
  handle(IpcChannel.GitWorktreeAdd, trusted, (r) => git.addWorktree(r.root, r.path, r.branch));
  handle(IpcChannel.GitWorktreeRemove, trusted, (r) => git.removeWorktree(r.root, r.path, r.force));
  handle(IpcChannel.GitInit, trusted, (r) => git.init(r.root));
  handle(IpcChannel.GitDiff, trusted, (r) => git.diff(r.root, r.path, r.force));
}
