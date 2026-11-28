import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitActionResult } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useSessionStore } from '../session/session.store';
import { relativeTime } from './relative-time';
import { GitGate } from './GitStates';
import { useGitBranches, useGitWorktrees, useRefreshGit } from './use-git';
import styles from './Git.module.css';

type Notice = { kind: 'warn' | 'error'; text: string } | null;
type Form = null | 'branch' | 'worktree';

/** Branches and worktrees of the session folder. */
export function GitPanel({ root }: { root: string }) {
  return <GitGate root={root}>{(status) => <Body root={root} status={status} />}</GitGate>;
}

function Body({
  root,
  status,
}: {
  root: string;
  status: {
    branch: string | null;
    head: string | null;
    upstream: string | null;
    changes: unknown[];
  };
}) {
  const { t, i18n } = useTranslation();
  const refresh = useRefreshGit();
  const cliId = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId]?.cliId : undefined));
  const startSession = useSessionStore((s) => s.start);
  const hasCommits = status.head !== null;
  const branches = useGitBranches(root, hasCommits);
  const worktrees = useGitWorktrees(root, hasCommits);
  const [switching, setSwitching] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [form, setForm] = useState<Form>(null);
  const [name, setName] = useState('');
  const [wtPath, setWtPath] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ path: string; dirty: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const describe = (r: Exclude<GitActionResult, { ok: true }>): string =>
    r.reason === 'would-overwrite'
      ? t('git.wouldOverwrite', { count: r.files.length, files: r.files.join(', ') })
      : r.message || t('git.actionFailed');

  const guard = async (fn: () => Promise<void>): Promise<void> => {
    try {
      await fn();
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  };

  const doSwitch = (to: string): void => {
    setNotice(null);
    setSwitching(to);
    void guard(async () => {
      const r = await luna.git.switchBranch(root, to);
      if (!r.ok)
        setNotice({ kind: r.reason === 'would-overwrite' ? 'warn' : 'error', text: describe(r) });
      await refresh();
    }).finally(() => setSwitching(null));
  };

  const submit = (): void => {
    setFormError(null);
    setBusy(true);
    void (async () => {
      try {
        const r =
          form === 'branch'
            ? await luna.git.createBranch(root, name.trim())
            : await luna.git.addWorktree(root, wtPath.trim(), name.trim());
        if (r.ok) {
          setForm(null);
          setName('');
          setWtPath('');
          await refresh();
        } else setFormError(describe(r));
      } catch (e) {
        setFormError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  const remove = (path: string, force: boolean): void => {
    setBusy(true);
    void guard(async () => {
      const r = await luna.git.removeWorktree(root, path, force);
      if (r.ok) setRemoving(null);
      else if (r.reason === 'dirty') setRemoving({ path, dirty: true });
      else {
        setRemoving(null);
        setNotice({ kind: 'error', text: describe(r) });
      }
      await refresh();
    }).finally(() => setBusy(false));
  };

  const head = status.branch ?? t('git.detached', { head: status.head });

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        {status.branch && <span className={styles.cur} aria-hidden="true" />}
        <b className={styles.headName} title={head}>
          {head}
        </b>
        <span className={styles.headRight}>{status.upstream ?? t('git.noUpstream')}</span>
      </div>

      {status.branch === null && hasCommits && (
        <div className={styles.note} data-kind="warn" role="alert">
          <span>{t('git.detachedWarning')}</span>
        </div>
      )}
      {notice && (
        <div className={styles.note} data-kind={notice.kind} role="alert">
          <span>{notice.text}</span>
          <div className={styles.row}>
            <Button onClick={() => setNotice(null)}>{t('git.dismiss')}</Button>
          </div>
        </div>
      )}

      {!hasCommits ? (
        <div className={styles.empty}>
          <b>{t('git.noCommits')}</b>
          <span>{t('git.noCommitsGit')}</span>
        </div>
      ) : (
        <>
          <div className={styles.section}>{t('git.branches')}</div>
          {branches.isPending ? (
            <div className={styles.skeleton} aria-busy="true">
              <span style={{ width: '60%' }} />
              <span style={{ width: '45%' }} />
            </div>
          ) : branches.isError ? (
            <div className={styles.note} data-kind="error" role="alert">
              <span>{branches.error.message}</span>
              <div className={styles.row}>
                <Button onClick={() => void branches.refetch()}>{t('git.tryAgain')}</Button>
              </div>
            </div>
          ) : (
            <ul className={styles.list}>
              {branches.data.map((b) => (
                <li key={b.name}>
                  <button
                    type="button"
                    className={styles.item}
                    aria-current={b.current || undefined}
                    disabled={b.current || switching !== null}
                    title={b.name}
                    onClick={() => doSwitch(b.name)}
                  >
                    <span className={styles.slot}>
                      {switching === b.name ? (
                        <span className={styles.spinner} aria-hidden="true" />
                      ) : b.current ? (
                        <span className={styles.cur} aria-hidden="true" />
                      ) : null}
                    </span>
                    <span className={styles.itemName}>{b.name}</span>
                    <span className={styles.itemRight}>
                      {switching === b.name
                        ? t('git.switching')
                        : b.current
                          ? t('git.current')
                          : relativeTime(b.when, i18n.language)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className={styles.section}>
            {t('git.worktrees')}
            {worktrees.data ? ` · ${worktrees.data.length}` : ''}
          </div>
          {worktrees.isError ? (
            <div className={styles.note} data-kind="error" role="alert">
              <span>{worktrees.error.message}</span>
            </div>
          ) : (
            <ul className={styles.list}>
              {worktrees.data?.map((w) => (
                <li key={w.path} className={styles.wt}>
                  <span className={styles.itemName} title={w.path}>
                    {w.path}
                  </span>
                  <span className={styles.itemRight}>
                    {w.current
                      ? t('git.thisFolder')
                      : (w.branch ?? t('git.detachedShort')) +
                        (w.changed > 0 ? ` · ${t('git.changedCount', { count: w.changed })}` : '')}
                  </span>
                  {!w.current && cliId && (
                    <Button
                      variant="ghost"
                      onClick={() => void guard(() => startSession(cliId, w.path))}
                      aria-label={t('git.openSessionIn', { path: w.path })}
                    >
                      {t('git.openSession')}
                    </Button>
                  )}
                  {!w.current && (
                    <Button
                      variant="ghost"
                      onClick={() => remove(w.path, false)}
                      disabled={busy}
                      aria-label={t('git.removeWorktree', { path: w.path })}
                    >
                      {t('git.remove')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {removing && (
            <div className={styles.note} data-kind="warn" role="alertdialog">
              <span>{t('git.removeDirty', { path: removing.path })}</span>
              <div className={styles.row}>
                <Button autoFocus onClick={() => setRemoving(null)}>
                  {t('git.keep')}
                </Button>
                <Button loading={busy} onClick={() => remove(removing.path, true)}>
                  {t('git.removeAnyway')}
                </Button>
              </div>
            </div>
          )}

          {form ? (
            <div className={styles.form}>
              <div className={styles.section}>
                {form === 'branch'
                  ? t('git.newBranchFrom', { branch: status.branch ?? status.head })
                  : t('git.newWorktree')}
              </div>
              {form === 'worktree' && (
                <input
                  className={styles.input}
                  value={wtPath}
                  placeholder={t('git.worktreePath')}
                  aria-label={t('git.worktreePath')}
                  onChange={(e) => setWtPath(e.target.value)}
                />
              )}
              <input
                className={styles.input}
                value={name}
                autoFocus
                placeholder={t('git.branchName')}
                aria-label={t('git.branchName')}
                aria-invalid={formError ? true : undefined}
                data-invalid={formError ? true : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && name.trim()) submit();
                  if (e.key === 'Escape') setForm(null);
                }}
              />
              {formError && (
                <span className={styles.errorText} role="alert">
                  {formError}
                </span>
              )}
              <div className={styles.row}>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={!name.trim() || (form === 'worktree' && !wtPath.trim())}
                  onClick={submit}
                >
                  {t('git.create')}
                </Button>
                <Button onClick={() => setForm(null)}>{t('editor.cancel')}</Button>
              </div>
            </div>
          ) : (
            <div className={styles.row} style={{ padding: 'var(--space-2) var(--space-3)' }}>
              <Button onClick={() => setForm('branch')}>{t('git.newBranch')}</Button>
              <Button onClick={() => setForm('worktree')}>{t('git.newWorktreeButton')}</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
