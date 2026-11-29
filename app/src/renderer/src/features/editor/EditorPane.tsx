import { useEffect, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import { Code2, Eye, RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Kbd } from '../../components/Kbd/Kbd';
import { luna } from '../../ipc/luna';
import { isDirty, type OpenFile } from '../workspace/workspace.logic';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { useResolvedTheme } from '../theme/use-resolved-theme';
import { applyLunaTheme } from './monaco-setup';
import styles from './EditorPane.module.css';

const CHECK_MS = 2000;

interface Props {
  localId: string;
  root: string;
  file: OpenFile;
}

export function EditorPane({ localId, root, file }: Props) {
  const { t } = useTranslation();
  const { open, edit, save, checkDisk, keepMine, loadTheirs, clearNotice } = useWorkspaceStore();
  const resolvedTheme = useResolvedTheme();
  const [theme, setTheme] = useState('vs-dark');
  const canPreview = /\.html?$/i.test(file.path);
  const [previewing, setPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const saveRef = useRef<() => void>(() => undefined);
  saveRef.current = () => void save(localId, root, file.path);

  useEffect(() => setTheme(applyLunaTheme(resolvedTheme)), [resolvedTheme]);

  useEffect(() => {
    if (!canPreview || !previewing) return;
    if (!luna.preview?.url) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    void luna.preview
      .url(root, file.path)
      .then((url) => {
        if (!cancelled) setPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [canPreview, file.path, previewing, root]);

  // Look for changes made by the CLI (or anything else) while the file is open.
  useEffect(() => {
    if (file.status !== 'ready') return;
    const id = window.setInterval(() => void checkDisk(localId, root, file.path), CHECK_MS);
    return () => window.clearInterval(id);
  }, [checkDisk, file.path, file.status, localId, root]);

  const onMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
  };

  const dirty = isDirty(file);
  const status = file.saving
    ? t('editor.saving')
    : file.disk === 'deleted'
      ? t('editor.deletedShort')
      : file.readOnly
        ? t('editor.readOnly')
        : dirty
          ? t('editor.unsaved')
          : '';

  if (file.status === 'loading') {
    return (
      <div className={styles.skeleton} aria-busy="true" aria-label={t('editor.loading')}>
        {[60, 80, 40, 70, 55, 75].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }
  if (file.status === 'error') {
    return (
      <div className={styles.center} role="alert">
        <b>{t('editor.readFailed')}</b>
        {file.error}
        <Button onClick={() => void open(localId, root, file.path, true)}>
          {t('explorer.tryAgain')}
        </Button>
      </div>
    );
  }
  if (file.status === 'binary') {
    return (
      <div className={styles.center}>
        <b>{t('editor.binaryTitle')}</b>
        {t('editor.binary', { size: formatSize(file.size) })}
      </div>
    );
  }
  if (file.status === 'large') {
    return (
      <div className={styles.center}>
        <b>{t('editor.largeTitle', { size: formatSize(file.size) })}</b>
        {t('editor.large')}
        <Button onClick={() => void open(localId, root, file.path, true)}>
          {t('editor.openAnyway')}
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.crumb}>
        <span className={styles.path} title={file.path}>
          <bdi>{file.path.replace(/\//g, ' › ')}</bdi>
        </span>
        <span className={styles.status} aria-live="polite">
          {status}
          {dirty && !file.saving && file.status === 'ready' && (
            <>
              {' · '}
              <Kbd>Ctrl</Kbd> <Kbd>S</Kbd>
            </>
          )}
        </span>
        {canPreview && (
          <span className={styles.previewControls}>
            {previewing && (
              <button
                type="button"
                className={styles.previewBtn}
                aria-label={t('editor.reloadPreview')}
                title={t('editor.reloadPreview')}
                onClick={() => setReloadTick((n) => n + 1)}
              >
                <RotateCw size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className={styles.previewBtn}
              data-on={previewing || undefined}
              onClick={() => setPreviewing((p) => !p)}
            >
              {previewing ? (
                <>
                  <Code2 size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{t('editor.code')}</span>
                </>
              ) : (
                <>
                  <Eye size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{t('editor.preview')}</span>
                </>
              )}
            </button>
          </span>
        )}
      </div>

      {file.error && (
        <div className={styles.note} data-tone="danger" role="alert">
          <span>
            <b>{t('editor.saveFailed')}</b> {file.error}
          </span>
          <span className={styles.acts}>
            <Button onClick={() => saveRef.current()}>{t('explorer.tryAgain')}</Button>
          </span>
        </div>
      )}
      {file.disk === 'changed' && (
        <div className={styles.note} data-tone="warn" role="alert">
          <span>
            <b>{t('editor.changedTitle')}</b> {t('editor.changed')}
          </span>
          <span className={styles.acts}>
            <Button onClick={() => void keepMine(localId, root, file.path)}>
              {t('editor.keepMine')}
            </Button>
            <Button onClick={() => void loadTheirs(localId, root, file.path)}>
              {t('editor.loadTheirs')}
            </Button>
          </span>
        </div>
      )}
      {file.disk === 'deleted' && (
        <div className={styles.note} data-tone="warn" role="alert">
          <span>
            <b>{t('editor.deletedTitle')}</b> {t('editor.deleted')}
          </span>
          <span className={styles.acts}>
            <Button onClick={() => saveRef.current()}>{t('editor.saveRecreate')}</Button>
          </span>
        </div>
      )}
      {file.readOnly && <div className={styles.note}>{t('editor.readOnlyNote')}</div>}
      {file.reloaded && (
        <div className={styles.note}>
          <span>{t('editor.reloaded')}</span>
          <span className={styles.acts}>
            <Button onClick={() => clearNotice(localId, file.path)}>{t('editor.dismiss')}</Button>
          </span>
        </div>
      )}

      <div className={styles.editor}>
        {canPreview && previewing ? (
          previewUrl ? (
            <iframe
              key={`${previewUrl}::${file.mtimeMs ?? 0}::${reloadTick}`}
              src={`${previewUrl}?v=${file.mtimeMs ?? 0}-${reloadTick}`}
              sandbox="allow-scripts allow-forms allow-same-origin"
              className={styles.previewFrame}
              title={file.path}
            />
          ) : (
            <iframe
              key={`doc::${file.mtimeMs ?? 0}::${reloadTick}`}
              srcDoc={file.content}
              sandbox="allow-scripts allow-forms"
              className={styles.previewFrame}
              title={file.path}
            />
          )
        ) : (
          <Editor
            path={`${root}::${file.path}`}
            value={file.content}
            theme={theme}
            onMount={onMount}
            onChange={(v) => edit(localId, file.path, v ?? '')}
            loading={null}
            options={{
              readOnly: file.readOnly || file.saving,
              minimap: { enabled: false },
              scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
              fontFamily: 'Geist Mono Variable, Cascadia Mono, Consolas, monospace',
              fontSize: 13,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              renderLineHighlight: 'line',
              padding: { top: 8 },
            }}
          />
        )}
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
