import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { PanelToggle } from '../layout/PanelToggle';
import { DiffPane } from '../git/DiffPane';
import { diffTarget, isDiffTab } from '../git/unified-diff';
import { SessionView } from '../session/SessionView';
import { SettingsView } from '../settings/SettingsView';
import { isSettingsTab } from '../settings/settings.store';
import { sessionTitle } from '../session/session-state';
import type { SessionEntry } from '../session/session.store';
import { baseName, emptyTabs, isDirty } from './workspace.logic';
import { useWorkspaceStore } from './workspace.store';
import styles from './WorkspaceArea.module.css';

/** Monaco is large, so the editor is only loaded when the first file is opened. */
const EditorPane = lazy(() =>
  import('../editor/EditorPane').then((m) => ({ default: m.EditorPane })),
);

/** The conversation and the open files as tabs, one visible at a time. */
export function WorkspaceArea({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const { localId, cwd } = session;
  const { tabs, active } = useWorkspaceStore((s) => s.bySession[localId] ?? emptyTabs);
  const { activate, close, save, open } = useWorkspaceStore();
  const [closing, setClosing] = useState<string | null>(null);
  const title = sessionTitle(session.items) || t('session.untitled');
  const current = tabs.find((f) => f.path === active) ?? null;
  const closingFile = tabs.find((f) => f.path === closing) ?? null;

  const requestClose = (path: string): void => {
    const file = tabs.find((f) => f.path === path);
    if (file && isDirty(file)) setClosing(path);
    else close(localId, path);
  };

  return (
    <div className={styles.root}>
      {tabs.length > 0 && (
        <div className={styles.tabs} role="tablist" aria-label={t('workspace.tabs')}>
          <PanelToggle side="left" />
          <button
            type="button"
            role="tab"
            aria-selected={active === null}
            className={styles.tab}
            onClick={() => activate(localId, null)}
          >
            <span className={styles.label}>{title}</span>
          </button>
          {tabs.map((f) => {
            const dirty = isDirty(f);
            return (
              <div key={f.path} className={styles.tab} data-on={active === f.path || undefined}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={active === f.path}
                  className={styles.tabMain}
                  title={f.path}
                  onClick={() => activate(localId, f.path)}
                  onAuxClick={(e) => e.button === 1 && requestClose(f.path)}
                >
                  <span className={styles.label}>
                    {isSettingsTab(f.path) ? t('settings.title') : baseName(f.path)}
                    {isDiffTab(f.path) ? ` · ${t('git.diffTab')}` : ''}
                  </span>
                  {f.saving && <span className={styles.spinner} aria-hidden="true" />}
                  {dirty && !f.saving && (
                    <>
                      <span className={styles.dot} aria-hidden="true" />
                      <span className={styles.sr}>{t('editor.unsaved')}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className={styles.x}
                  aria-label={t('workspace.closeTab', { name: baseName(f.path) })}
                  onClick={() => requestClose(f.path)}
                >
                  <X size={12} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            );
          })}
          <PanelToggle side="right" />
        </div>
      )}

      <div className={styles.body} hidden={current !== null}>
        <SessionView session={session} showToggles={tabs.length === 0} />
      </div>

      {current && (
        <div className={styles.body}>
          {isSettingsTab(current.path) ? (
            <SettingsView />
          ) : isDiffTab(current.path) ? (
            <DiffPane
              key={current.path}
              root={cwd}
              path={diffTarget(current.path)}
              onOpenFile={() => void open(localId, cwd, diffTarget(current.path))}
            />
          ) : (
            <Suspense fallback={<div aria-busy="true" aria-label={t('editor.loading')} />}>
              <EditorPane key={current.path} localId={localId} root={cwd} file={current} />
            </Suspense>
          )}
        </div>
      )}

      {closingFile && (
        <div className={styles.scrim}>
          <div
            className={styles.confirm}
            role="alertdialog"
            aria-labelledby="close-title"
            onKeyDown={(e) => e.key === 'Escape' && setClosing(null)}
          >
            <b id="close-title">{t('editor.closeTitle', { name: baseName(closingFile.path) })}</b>
            <span>{t('editor.closeBody')}</span>
            <div className={styles.row}>
              <Button
                variant="primary"
                autoFocus
                onClick={() => {
                  void save(localId, cwd, closingFile.path).then(() => {
                    const after = useWorkspaceStore
                      .getState()
                      .bySession[localId]?.tabs.find((f) => f.path === closingFile.path);
                    if (after && !isDirty(after)) close(localId, closingFile.path);
                  });
                  setClosing(null);
                }}
              >
                {t('editor.save')}
              </Button>
              <Button
                onClick={() => {
                  close(localId, closingFile.path);
                  setClosing(null);
                }}
              >
                {t('editor.dontSave')}
              </Button>
              <Button variant="ghost" onClick={() => setClosing(null)}>
                {t('editor.cancel')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
