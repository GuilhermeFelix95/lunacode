import { useTranslation } from 'react-i18next';
import type { CliSummary } from '@luna/shared';
import type { MenuEntry } from '../../components/Menu/Menu';
import { useClis } from '../cli/use-clis';

/** One menu row per agent (CLI): its position as hint, disabled when it is not on the PATH. */
export function useAgentEntries(onPick: (cli: CliSummary) => void): MenuEntry[] {
  const { t } = useTranslation();
  const { data } = useClis();
  return (data ?? []).map((cli, index) => {
    const missing = cli.detection.status === 'not-installed';
    return {
      id: cli.id,
      label: cli.displayName,
      hint: missing ? t('cli.notInstalled') : index + 1,
      disabled: missing,
      onSelect: () => onPick(cli),
    };
  });
}
