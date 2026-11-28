import type { TFunction } from 'i18next';
import type { EffortInfo, PermissionModeInfo } from '@luna/shared';

/** Translated mode name; ids the app has no translation for keep the CLI's own text. */
export function modeLabel(t: TFunction, mode: PermissionModeInfo): string {
  return t(`cli.mode.${mode.id}.label`, { defaultValue: mode.label });
}

export function modeDescription(t: TFunction, mode: PermissionModeInfo): string | undefined {
  return mode.description
    ? t(`cli.mode.${mode.id}.description`, { defaultValue: mode.description })
    : undefined;
}

export function effortLabel(t: TFunction, level: EffortInfo): string {
  return t(`cli.effort.${level.id}`, { defaultValue: level.label });
}
