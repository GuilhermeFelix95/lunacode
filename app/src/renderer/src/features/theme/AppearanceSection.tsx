import { useTranslation } from 'react-i18next';
import skylineThumb from '../../assets/themes/gta-vi/skyline.webp';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { themeKey, usePluginThemeStore } from './plugin-theme.store';
import { isGtaViTheme, type ThemeMode } from './resolve-theme';
import { useThemeStore } from './theme.store';
import styles from './AppearanceSection.module.css';

const GTA_VI_MODES: ThemeMode[] = ['gta-vi-light', 'gta-vi-dark'];

/** Settings > Appearance: the Luna default, built-in extra themes, and active plugin themes. */
export function AppearanceSection() {
  const { t } = useTranslation();
  const { data } = usePluginContributions();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const selected = usePluginThemeStore((s) => s.selected);
  const select = usePluginThemeStore((s) => s.select);
  const themes = data?.themes ?? [];
  const pluginActive = themes.some((x) => themeKey(x.pluginId, x.id) === selected)
    ? selected
    : null;
  const activeMode: ThemeMode = (mode as string) === 'gta-vi' ? 'gta-vi-dark' : mode;
  const isGtaVi = isGtaViTheme(activeMode) && pluginActive === null;
  const isDefault = !isGtaVi && pluginActive === null;

  const chooseDefault = () => {
    select(null);
    if (isGtaViTheme(activeMode)) setMode('system');
  };

  const chooseGtaVi = (variant: ThemeMode) => {
    select(null);
    setMode(variant);
  };

  const choosePlugin = (key: string) => {
    select(key);
    if (isGtaViTheme(activeMode)) setMode('dark');
  };

  return (
    <section className={styles.section} aria-labelledby="appearance-title">
      <h2 id="appearance-title" className={styles.title}>
        {t('appearance.title')}
      </h2>
      <div className={styles.list} role="radiogroup" aria-labelledby="appearance-title">
        <label className={styles.item}>
          <input type="radio" name="plugin-theme" checked={isDefault} onChange={chooseDefault} />
          <span className={styles.name}>{t('appearance.default')}</span>
        </label>
        {GTA_VI_MODES.map((variant) => (
          <label key={variant} className={styles.item}>
            <input
              type="radio"
              name="plugin-theme"
              checked={isGtaVi && activeMode === variant}
              onChange={() => chooseGtaVi(variant)}
            />
            <img src={skylineThumb} alt="" className={styles.thumb} />
            <span className={styles.name}>{t(`theme.${variant}`)}</span>
            <span className={styles.meta}>{t('appearance.builtIn')}</span>
          </label>
        ))}
        {themes.map((theme) => {
          const key = themeKey(theme.pluginId, theme.id);
          return (
            <label key={key} className={styles.item}>
              <input
                type="radio"
                name="plugin-theme"
                checked={pluginActive === key}
                onChange={() => choosePlugin(key)}
              />
              <span className={styles.name}>{theme.label}</span>
              <span className={styles.meta}>{theme.pluginId}</span>
            </label>
          );
        })}
      </div>
      {isGtaVi && <p className={styles.hint}>{t('appearance.gtaViNotice')}</p>}
      {themes.length === 0 && <p className={styles.hint}>{t('appearance.none')}</p>}
    </section>
  );
}
