import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Gauge,
  GitBranch,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  OrchestratorSessionConfig,
  OrchestratorTaskRecord,
  UsageInfo,
  UsageWindow,
} from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { ApprovalCard } from '../session/ApprovalCard';
import { useSessionStore } from '../session/session.store';
import { useOrchestratorStore } from './orchestrator.store';
import {
  buildOrchestratorStage,
  type StageAgentNode,
  type StageBeam,
  type StageTone,
} from './orchestrator-stage.logic';
import { computeQuotaDeltas, summarizeOrchestratorUsage } from './orchestrator-usage.logic';
import styles from './OrchestratorPanel.module.css';

const EMPTY_CONFIG: OrchestratorSessionConfig = { enabled: false, roles: [] };
const EMPTY_TASKS: OrchestratorTaskRecord[] = [];
const STAGE_W = 340;

interface Point {
  x: number;
  y: number;
}

function computeLayout(count: number): { height: number; maestro: Point; nodes: Point[] } {
  if (count <= 0) {
    return { height: 120, maestro: { x: STAGE_W / 2, y: 58 }, nodes: [] };
  }
  const maestro: Point = { x: STAGE_W / 2, y: 46 };
  if (count <= 3) {
    const y = 166;
    const xs =
      count === 1 ? [STAGE_W / 2] : count === 2 ? [95, 245] : [62, STAGE_W / 2, STAGE_W - 62];
    return { height: 228, maestro, nodes: xs.map((x) => ({ x, y })) };
  }
  const topCount = Math.ceil(count / 2);
  const bottomCount = count - topCount;
  const nodes: Point[] = [];
  const spread = (n: number, y: number) => {
    const pad = n >= 4 ? 46 : 62;
    const span = STAGE_W - pad * 2;
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? STAGE_W / 2 : pad + (span * i) / (n - 1);
      nodes.push({ x, y });
    }
  };
  spread(topCount, 146);
  spread(bottomCount, 240);
  return { height: 298, maestro, nodes };
}

function curvePath(a: Point, b: Point, callout?: boolean): { d: string; mid: Point } {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  if (callout) {
    // Dramatic arc curving above/between specialists so peer-to-peer callouts stand out clearly.
    const lift = Math.abs(a.y - b.y) < 20 ? -52 : -26;
    const cx = mx;
    const cy = my + lift;
    return {
      d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
      mid: { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y },
    };
  }
  const dx = b.x - a.x;
  const cx = mx - dx * 0.12;
  const cy = my;
  return {
    d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
    mid: { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y },
  };
}

function formatDuration(startedAt: number, finishedAt: number | undefined, now: number): string {
  const secs = Math.max(0, Math.floor(((finishedAt ?? now) - startedAt) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

function toneColor(tone: StageTone): string {
  switch (tone) {
    case 'warning':
      return '#f59e0b';
    case 'danger':
      return 'var(--color-danger)';
    case 'success':
      return 'var(--color-success)';
    case 'accent':
      return 'var(--color-accent)';
    default:
      return 'var(--color-border-strong)';
  }
}

export function OrchestratorPanel({
  sessionId,
  maestroCliId,
}: {
  sessionId: string;
  maestroCliId: string;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const config = useOrchestratorStore((s) => s.configBySession[sessionId] ?? EMPTY_CONFIG);
  const tasks = useOrchestratorStore((s) => s.tasksBySession[sessionId] ?? EMPTY_TASKS);
  const pendingPermissions = useOrchestratorStore((s) => s.pendingPermissions);
  const maestroContext = useSessionStore((s) => s.sessions[sessionId]?.context);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showUsage, setShowUsage] = useState(false);
  const [quotaTick, setQuotaTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const baselineQuotaRef = useRef<Record<string, UsageWindow[]>>({});

  const stage = useMemo(() => buildOrchestratorStage(config.roles, tasks), [config.roles, tasks]);

  // Snapshot each involved CLI's plan usage windows once so we can show delta spent in this session.
  const involvedClis = useMemo(() => {
    const ids = new Set<string>([maestroCliId]);
    for (const r of config.roles) ids.add(r.cliId);
    for (const task of tasks) ids.add(task.cliId);
    return Array.from(ids);
  }, [maestroCliId, config.roles, tasks]);

  useEffect(() => {
    for (const cliId of involvedClis) {
      if (baselineQuotaRef.current[cliId]) continue;
      const cached = queryClient.getQueryData<UsageInfo | null>(['usage', cliId]);
      if (cached?.windows && cached.windows.length > 0) {
        baselineQuotaRef.current[cliId] = cached.windows.map((w) => ({ ...w }));
      }
    }
  }, [involvedClis, queryClient, quotaTick]);

  const usageSummary = useMemo(() => summarizeOrchestratorUsage(tasks, now), [tasks, now]);
  const quotaDeltas = useMemo(() => {
    void quotaTick;
    const current: Record<string, UsageWindow[]> = {};
    for (const cliId of involvedClis) {
      const cached = queryClient.getQueryData<UsageInfo | null>(['usage', cliId]);
      if (cached?.windows && cached.windows.length > 0) current[cliId] = cached.windows;
    }
    return computeQuotaDeltas(baselineQuotaRef.current, current);
  }, [involvedClis, queryClient, quotaTick]);

  const fmtNum = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);
  const fmtTokens = (n: number): string =>
    n >= 1000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : fmtNum.format(n);
  const fmtMs = (ms: number): string => {
    const secs = Math.max(0, Math.round(ms / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  };
  const refreshQuota = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['usage'] }).then(() => {
      setQuotaTick((n) => n + 1);
    });
  };

  // Tick every second while at least one worker is running so timers stay live.
  useEffect(() => {
    if (stage.runningCount === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stage.runningCount]);

  const layout = useMemo(() => computeLayout(stage.agents.length), [stage.agents.length]);

  const pointOf = (id: string): Point | null => {
    if (id === 'maestro') return layout.maestro;
    const idx = stage.agents.findIndex((a) => a.id === id);
    return idx >= 0 ? (layout.nodes[idx] ?? null) : null;
  };

  const narrative = (() => {
    const inter = stage.interaction;
    switch (inter.kind) {
      case 'review_callout':
        return t('orchestrator.stage.narrativeReviewCallout', {
          from: inter.fromName,
          to: inter.toName,
        });
      case 'error_handoff':
        return t('orchestrator.stage.narrativeErrorHandoff', {
          from: inter.fromName,
          to: inter.toName,
        });
      case 'dispatch':
        return t('orchestrator.stage.narrativeDispatch', {
          to: inter.toName,
          title: inter.taskTitle,
        });
      case 'review_feedback':
        return t('orchestrator.stage.narrativeReviewFeedback', { from: inter.fromName });
      case 'failed':
        return t('orchestrator.stage.narrativeFailed', { from: inter.fromName });
      case 'completed':
        return t('orchestrator.stage.narrativeCompleted', { count: stage.completedCount });
      default:
        return config.enabled
          ? t('orchestrator.stage.narrativeReady')
          : t('orchestrator.stage.narrativeOff');
    }
  })();

  const bubbleFor = (agent: StageAgentNode): string | null => {
    const inter = stage.interaction;
    if (inter.kind === 'review_callout') {
      if (agent.id === inter.fromId) return t('orchestrator.stage.bubbleFlagged');
      if (agent.id === inter.toId) return t('orchestrator.stage.bubbleFixing');
    }
    if (inter.kind === 'error_handoff') {
      if (agent.id === inter.fromId) return t('orchestrator.stage.bubbleError');
      if (agent.id === inter.toId) return t('orchestrator.stage.bubbleRecovering');
    }
    if (inter.kind === 'review_feedback' && agent.id === inter.fromId) {
      return t('orchestrator.stage.bubbleReviewNotes');
    }
    if (agent.state === 'working') return t('orchestrator.stage.bubbleWorking');
    return null;
  };

  const visibleTasks = useMemo(() => {
    const filtered = selectedRoleId ? tasks.filter((x) => x.roleId === selectedRoleId) : tasks;
    return [...filtered].reverse();
  }, [tasks, selectedRoleId]);

  const selectedAgent = stage.agents.find((a) => a.id === selectedRoleId) ?? null;

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.monogram} aria-hidden="true">
            L
          </span>
          <span className={styles.heading}>{t('orchestrator.title')}</span>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.usageBtn}
            aria-expanded={showUsage}
            data-active={showUsage || undefined}
            title={t('orchestrator.usage.buttonTitle')}
            onClick={() => {
              setShowUsage((v) => !v);
              setQuotaTick((n) => n + 1);
            }}
          >
            <Gauge size={13} strokeWidth={1.9} aria-hidden="true" />
            <span>{t('orchestrator.usage.button')}</span>
          </button>
          <span
            className={styles.pill}
            data-tone={
              stage.runningCount > 0
                ? stage.interaction.tone
                : stage.failedCount > 0
                  ? 'danger'
                  : stage.completedCount > 0
                    ? 'success'
                    : 'neutral'
            }
          >
            {stage.runningCount > 0
              ? t('orchestrator.stage.runningBadge', { count: stage.runningCount })
              : tasks.length > 0
                ? t('orchestrator.stage.doneBadge', { count: stage.completedCount })
                : t('orchestrator.stage.standbyBadge')}
          </span>
        </div>
      </header>

      {showUsage && (
        <section className={styles.usageCard} aria-label={t('orchestrator.usage.title')}>
          <div className={styles.usageHead}>
            <span className={styles.usageTitle}>{t('orchestrator.usage.title')}</span>
            <button
              type="button"
              className={styles.usageRefresh}
              title={t('orchestrator.usage.refreshQuota')}
              onClick={refreshQuota}
            >
              <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.usageRow}>
            <span className={styles.usageLabel}>{t('orchestrator.usage.maestroContext')}</span>
            {maestroContext ? (
              <span className={styles.usageVal}>
                {Math.round(Math.min(maestroContext.used / maestroContext.max, 1) * 100)}% (
                {fmtTokens(maestroContext.used)} / {fmtTokens(maestroContext.max)})
              </span>
            ) : (
              <span className={styles.usageMuted}>—</span>
            )}
          </div>
          {maestroContext && (
            <div className={styles.usageBar} aria-hidden="true">
              <div
                className={styles.usageBarFill}
                style={{
                  width: `${Math.round(Math.min(maestroContext.used / maestroContext.max, 1) * 100)}%`,
                }}
              />
            </div>
          )}

          <div className={styles.usageMetrics}>
            <div>
              <span className={styles.metricLabel}>{t('orchestrator.usage.tasks')}</span>
              <strong className={styles.metricValue}>{usageSummary.taskCount}</strong>
            </div>
            <div>
              <span className={styles.metricLabel}>{t('orchestrator.usage.workerTokens')}</span>
              <strong className={styles.metricValue}>
                {usageSummary.totalWorkerTokens > 0
                  ? fmtTokens(usageSummary.totalWorkerTokens)
                  : '—'}
              </strong>
            </div>
            <div>
              <span className={styles.metricLabel}>{t('orchestrator.usage.time')}</span>
              <strong className={styles.metricValue}>
                {usageSummary.totalDurationMs > 0 ? fmtMs(usageSummary.totalDurationMs) : '—'}
              </strong>
            </div>
            {usageSummary.hasCost && (
              <div>
                <span className={styles.metricLabel}>{t('orchestrator.usage.cost')}</span>
                <strong className={styles.metricValue}>
                  ${usageSummary.totalCostUsd.toFixed(3)}
                </strong>
              </div>
            )}
          </div>

          {usageSummary.byRole.length > 0 && (
            <div className={styles.usageSection}>
              <span className={styles.usageSub}>{t('orchestrator.usage.byRole')}</span>
              {usageSummary.byRole.map((row) => (
                <div key={row.roleId} className={styles.usageRoleRow}>
                  <span className={styles.usageRoleName}>
                    <AgentIcon cliId={row.cliId} size={12} />
                    <span>{row.roleName}</span>
                    <span className={styles.usageMuted}>×{row.calls}</span>
                  </span>
                  <span className={styles.usageRoleStats}>
                    {row.usedTokens > 0 ? `${fmtTokens(row.usedTokens)} tok` : ''}
                    {row.hasCost ? ` · $${row.costUsd.toFixed(3)}` : ''}
                    {` · ${fmtMs(row.durationMs)}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {quotaDeltas.length > 0 && (
            <div className={styles.usageSection}>
              <span className={styles.usageSub}>{t('orchestrator.usage.planDelta')}</span>
              {quotaDeltas.map((q) => (
                <div key={`${q.cliId}-${q.windowId}`} className={styles.usageRoleRow}>
                  <span className={styles.usageRoleName}>
                    <AgentIcon cliId={q.cliId} size={12} />
                    <span>{q.label}</span>
                  </span>
                  <span className={styles.usageRoleStats}>
                    {q.before}% → {q.after}%
                    {q.delta !== 0 ? ` (${q.delta > 0 ? '+' : ''}${q.delta}%)` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className={styles.stageCard} aria-label={t('orchestrator.stage.label')}>
        <div className={styles.stage} style={{ height: layout.height }}>
          <svg
            className={styles.svg}
            viewBox={`0 0 ${STAGE_W} ${layout.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Resting guide lines from Maestro to each specialist */}
            {layout.nodes.map((pt, idx) => {
              const agent = stage.agents[idx];
              if (!agent) return null;
              const { d } = curvePath(layout.maestro, pt, false);
              return <path key={`guide-${agent.id}`} d={d} className={styles.guidePath} />;
            })}

            {/* Active animated beams + traveling signal packets */}
            {stage.interaction.beams.map((beam: StageBeam) => {
              const from = pointOf(beam.from);
              const to = pointOf(beam.to);
              if (!from || !to) return null;
              const { d, mid } = curvePath(from, to, beam.callout);
              const color = toneColor(beam.tone);
              const pathId = `beam-${sessionId}-${beam.id}`;
              return (
                <g key={beam.id}>
                  <path
                    id={pathId}
                    d={d}
                    className={beam.callout ? styles.calloutPath : styles.activePath}
                    style={{ stroke: color }}
                  />
                  <circle r={beam.callout ? 4.5 : 3.5} fill={color} className={styles.packet}>
                    <animateMotion dur={beam.callout ? '1.35s' : '1.7s'} repeatCount="indefinite">
                      <mpath href={`#${pathId}`} />
                    </animateMotion>
                  </circle>
                  {beam.callout && (
                    <>
                      <circle r={3} fill={color} opacity="0.65">
                        <animateMotion dur="1.35s" begin="0.65s" repeatCount="indefinite">
                          <mpath href={`#${pathId}`} />
                        </animateMotion>
                      </circle>
                      <g transform={`translate(${mid.x}, ${mid.y})`}>
                        <circle r={10} fill={color} className={styles.calloutPulse} />
                        <circle r={8} fill={color} />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#fff"
                          fontSize="10"
                          fontWeight="700"
                        >
                          !
                        </text>
                      </g>
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Maestro hub node */}
          <div
            className={styles.maestroNode}
            data-active={stage.runningCount > 0 || undefined}
            style={{
              left: `${(layout.maestro.x / STAGE_W) * 100}%`,
              top: `${(layout.maestro.y / layout.height) * 100}%`,
            }}
          >
            <div className={styles.maestroBadge}>
              <span className={styles.maestroL}>L</span>
              <span className={styles.maestroCli}>
                <AgentIcon cliId={maestroCliId} size={11} />
              </span>
            </div>
            <span className={styles.nodeName}>Maestro</span>
          </div>

          {/* Specialist role nodes */}
          {stage.agents.map((agent, idx) => {
            const pt = layout.nodes[idx];
            if (!pt) return null;
            const bubble = bubbleFor(agent);
            const isSelected = selectedRoleId === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                className={styles.agentNode}
                data-state={agent.state}
                data-selected={isSelected || undefined}
                style={{
                  left: `${(pt.x / STAGE_W) * 100}%`,
                  top: `${(pt.y / layout.height) * 100}%`,
                }}
                onClick={() => setSelectedRoleId((cur) => (cur === agent.id ? null : agent.id))}
                title={`${agent.name} (${agent.modelId ?? agent.cliId})`}
              >
                {bubble && (
                  <span className={styles.bubble} data-state={agent.state}>
                    {bubble}
                  </span>
                )}
                <span className={styles.avatar}>
                  <AgentIcon cliId={agent.cliId} size={15} />
                  {agent.state === 'done' && (
                    <span className={styles.badgeDone} aria-hidden="true">
                      <Check size={9} strokeWidth={3} />
                    </span>
                  )}
                  {agent.state === 'flagged' && (
                    <span className={styles.badgeFlag} aria-hidden="true">
                      <AlertTriangle size={9} strokeWidth={2.6} />
                    </span>
                  )}
                  {agent.state === 'error' && (
                    <span className={styles.badgeErr} aria-hidden="true">
                      <X size={9} strokeWidth={3} />
                    </span>
                  )}
                  {agent.state === 'working' && (
                    <span className={styles.workDots} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </span>
                <span className={styles.nodeName}>{agent.name}</span>
                {agent.latestTask && agent.state === 'working' ? (
                  <span className={styles.nodeTimer}>
                    {formatDuration(agent.latestTask.startedAt, undefined, now)}
                  </span>
                ) : (
                  <span className={styles.nodeModel}>{agent.modelId ?? agent.cliId}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className={styles.narrative} data-tone={stage.interaction.tone}>
          <span
            className={styles.narrativeDot}
            data-pulse={stage.runningCount > 0 || undefined}
            aria-hidden="true"
          />
          <span className={styles.narrativeText}>{narrative}</span>
        </div>
      </section>

      {selectedAgent && (
        <div className={styles.filterRow}>
          <span>{t('orchestrator.stage.filteringBy', { name: selectedAgent.name })}</span>
          <button
            type="button"
            className={styles.clearFilter}
            onClick={() => setSelectedRoleId(null)}
          >
            {t('orchestrator.stage.showAll')}
          </button>
        </div>
      )}

      {visibleTasks.length === 0 ? (
        <div className={styles.empty}>
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
          <p>
            {config.enabled
              ? t('orchestrator.stage.emptyEnabled')
              : t('orchestrator.stage.emptyDisabled')}
          </p>
        </div>
      ) : (
        <section className={styles.list} aria-label={t('orchestrator.tasksLabel')}>
          {visibleTasks.map((task) => {
            const isOpen = !!expanded[task.id];
            const perms = pendingPermissions[task.workerSessionId] ?? [];
            return (
              <div key={task.id} className={styles.card} data-status={task.status}>
                <button
                  type="button"
                  className={styles.cardHead}
                  onClick={() => setExpanded((p) => ({ ...p, [task.id]: !isOpen }))}
                >
                  {isOpen ? (
                    <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
                  )}
                  <span className={styles.dot} data-status={task.status} aria-hidden="true" />
                  <span className={styles.role}>{task.roleName}</span>
                  <span className={styles.cardTitle}>{task.title}</span>
                  <span className={styles.duration}>
                    {formatDuration(task.startedAt, task.finishedAt, now)}
                  </span>
                </button>
                <div className={styles.cardSub}>
                  <AgentIcon cliId={task.cliId} size={11} />
                  <span>{task.modelId ?? task.cliId}</span>
                  {task.worktreePath && <GitBranch size={11} strokeWidth={2} aria-hidden="true" />}
                </div>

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
      )}
    </div>
  );
}
