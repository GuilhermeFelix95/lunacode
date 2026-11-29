import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Folder, FolderPlus, House, Workflow } from 'lucide-react';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { ChoiceDialog, type ChoiceOption } from '../../components/ChoiceDialog/ChoiceDialog';
import { luna } from '../../ipc/luna';
import { useLayoutStore } from '../layout/layout.store';
import { OrchestratorSetupModal } from '../orchestrator/OrchestratorSetupModal';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { useSessionStore } from '../session/session.store';
import { useClis } from '../cli/use-clis';
import styles from './NewSession.module.css';

/** "Add project": pick a folder (or none, which uses Luna's default folder), then the agent that will work in it. Ctrl N asks for an agent in the current folder. */
export function NewSession() {
  const { t } = useTranslation();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const start = useSessionStore((s) => s.start);
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const [folder, setFolder] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [configuringOrch, setConfiguringOrch] = useState(false);
  const setPendingDraftConfig = useOrchestratorStore((s) => s.setPendingDraftConfig);
  const close = useCallback(() => {
    setFolder(null);
    setConfiguringOrch(false);
  }, []);
  const closeChoice = useCallback(() => setChoosing(false), []);
  const { data: clis } = useClis();
  const hasInstalled = (clis ?? []).some((c) => c.detection.status === 'installed');
  const sourceOptions: ChoiceOption[] = [
    {
      id: 'pick',
      icon: <Folder size={20} strokeWidth={1.75} aria-hidden="true" />,
      label: t('cli.pickFolder'),
      description: t('cli.pickFolderHint'),
      onSelect: () => void (async () => setFolder(await luna.dialog.pickFolder()))(),
    },
    {
      id: 'none',
      icon: <House size={20} strokeWidth={1.75} aria-hidden="true" />,
      label: t('cli.noFolder'),
      description: t('cli.noFolderHint'),
      onSelect: () => void (async () => setFolder(await luna.workspace.defaultFolder()))(),
    },
  ];
  const agentOptions: ChoiceOption[] = [
    {
      id: 'orchestrator',
      icon: <Workflow size={20} strokeWidth={1.75} aria-hidden="true" />,
      label: t('orchestrator.title'),
      description: t('orchestrator.newSessionHint'),
      badge: { text: t('orchestrator.badge'), tone: 'ok' },
      disabled: !hasInstalled,
      onSelect: () => setConfiguringOrch(true),
    },
    ...(clis ?? []).map((cli): ChoiceOption => {
      const { detection } = cli;
      const installed = detection.status === 'installed';
      return {
        id: cli.id,
        icon: <AgentIcon cliId={cli.id} size={22} />,
        label: cli.displayName,
        description: installed
          ? detection.version
            ? `v${detection.version}`
            : undefined
          : t('cli.notInstalled'),
        badge: installed
          ? {
              text: t(`cli.auth.${detection.auth}`),
              tone: detection.auth === 'logged-in' ? 'ok' : 'warn',
            }
          : { text: t('cli.unavailable'), tone: 'warn' },
        disabled: !installed,
        onSelect: () => {
          if (folder) void start(cli.id, folder);
        },
      };
    }),
  ];

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void (async () => setFolder(active?.cwd ?? (await luna.workspace.defaultFolder())))();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active?.cwd]);

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={t('cli.addProject')}
        data-collapsed={collapsed || undefined}
        title={collapsed ? t('cli.addProject') : undefined}
        onClick={() => setChoosing(true)}
      >
        <FolderPlus size={15} strokeWidth={1.75} aria-hidden="true" />
        {!collapsed && <span>{t('cli.addProject')}</span>}
      </button>
      {choosing && (
        <ChoiceDialog
          title={t('cli.addProject')}
          subtitle={t('cli.addProjectHint')}
          options={sourceOptions}
          onClose={closeChoice}
        />
      )}
      {folder && !configuringOrch && (
        <ChoiceDialog
          title={t('cli.chooseAgent')}
          subtitle={t('cli.chooseAgentFor', {
            folder: folder.split(/[\\/]/).filter(Boolean).pop(),
          })}
          options={agentOptions}
          onClose={close}
        />
      )}
      {folder && configuringOrch && (
        <OrchestratorSetupModal
          cwd={folder}
          showMaestroPicker
          initialConfig={{ enabled: true, roles: [] }}
          onConfirm={(config, maestroCliId) => {
            if (maestroCliId) {
              setPendingDraftConfig(config);
              void start(maestroCliId, folder);
            }
            close();
          }}
          onClose={close}
        />
      )}
    </div>
  );
}
