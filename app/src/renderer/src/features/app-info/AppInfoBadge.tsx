import { useTranslation } from 'react-i18next';
import { useAppInfo } from './use-app-info';

export function AppInfoBadge() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useAppInfo();

  if (isPending) return <span>{t('status.loading')}</span>;
  if (isError) return <span>{t('status.error')}</span>;
  return (
    <span>
      {data.name} v{data.version} · {data.platform}
    </span>
  );
}
