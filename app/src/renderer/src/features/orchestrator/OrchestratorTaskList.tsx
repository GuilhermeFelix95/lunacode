import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import type { OrchestratorTaskRecord } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { ApprovalCard } from '../session/ApprovalCard';
import { useOrchestratorStore } from './orchestrator.store';
import styles from './OrchestratorTaskList.module.css';

const EMPTY_TASKS: OrchestratorTaskRecord[] = [];

export function OrchestratorTaskList({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation();
  const tasks = useOrchestratorStore((s) => s.tasksBySession[sessionId] ?? EMPTY_TASKS);
  const pendingPermissions = useOrchestratorStore((s) => s.pendingPermissions);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (tasks.length === 0) return null;

  return (
    <section className={styles.root} aria-label={t('orchestrator.tasksLabel')}>
      {tasks.map((task) => {
        const isOpen = !!expanded[task.id];
        const perms = pendingPermissions[task.workerSessionId] ?? [];
        return (
          <div key={task.id} className={styles.card} data-status={task.status}>
            <button
              type="button"
              className={styles.head}
              onClick={() => setExpanded((p) => ({ ...p, [task.id]: !isOpen }))}
            >
              {isOpen ? (
                <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
              ) : (
                <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
              )}
              <span className={styles.dot} data-status={task.status} aria-hidden="true" />
              <span className={styles.role}>{task.roleName}</span>
              <span className={styles.title}>{task.title}</span>
              <span className={styles.meta}>
                <AgentIcon cliId={task.cliId} size={13} />
                <span>{task.modelId ?? task.cliId}</span>
                {task.worktreePath && <GitBranch size={12} strokeWidth={2} aria-hidden="true" />}
              </span>
            </button>

            {perms.map((req) => (
              <div key={req.id} className={styles.perm}>
                <ApprovalCard localId={task.workerSessionId} request={req} />
              </div>
            ))}

            {isOpen && (
              <div className={styles.body}>
                <p className={styles.brief}>
                  <b>{t('orchestrator.brief')}:</b> {task.brief}
                </p>
                {task.summary && <pre className={styles.output}>{task.summary}</pre>}
                {task.error && <p className={styles.error}>{task.error}</p>}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
