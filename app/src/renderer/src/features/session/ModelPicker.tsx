import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Cpu } from 'lucide-react';
import { Menu } from '../../components/Menu/Menu';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useSessionStore, type SessionEntry } from './session.store';
import styles from './ModePicker.module.css';

/** Model button with a popup; the list comes from the CLI itself when the menu opens. */
export function ModelPicker({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const { data } = useClis();
  const setModel = useSessionStore((s) => s.setModel);
  const [open, setOpen] = useState(false);
  const supported = data?.find((c) => c.id === session.cliId)?.capabilities.switchModel ?? false;
  const models = useQuery({
    queryKey: session.draft
      ? ['cli', session.cliId, session.cwd, 'models']
      : ['session', session.localId, 'models'],
    queryFn: () =>
      session.draft
        ? luna.session.listModelsFor(session.cliId, session.cwd)
        : luna.session.listModels(session.localId),
    enabled: supported && open,
    staleTime: Infinity,
  });
  if (!supported || session.restoring || session.restoreError) return null;
  const current = models.data?.find((m) => m.id === session.model);

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <Cpu size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>
          {t('session.model')}: {current?.label ?? session.model ?? t('session.modelDefault')}
        </span>
        <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.popup}>
          <Menu
            label={t('session.model')}
            searchPlaceholder={t('session.modelsFilter')}
            onClose={() => setOpen(false)}
            entries={
              models.data?.map((m) => ({
                id: m.id,
                label: m.label,
                ...(m.description && { description: m.description }),
                selected: m.id === session.model,
                onSelect: () => void setModel(session.localId, m.id),
              })) ?? [
                {
                  id: 'loading',
                  label: t('session.modelsLoading'),
                  disabled: true,
                  onSelect: () => {},
                },
              ]
            }
          />
        </div>
      )}
    </div>
  );
}
