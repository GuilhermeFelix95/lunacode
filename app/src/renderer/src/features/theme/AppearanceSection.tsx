import { useTranslation } from 'react-i18next';
import skylineThumb from '../../assets/themes/gta-vi/skyline.webp';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { themeKey, usePluginThemeStore } from './plugin-theme.store';
import { useThemeStore } from './theme.store';
import styles from './AppearanceSection.module.css';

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
  const isGtaVi = mode === 'gta-vi' && pluginActive === null;
  const isDefault = !isGtaVi && pluginActive === null;

  const chooseDefault = () => {
    select(null);
    if (mode === 'gta-vi') setMode('system');
  };

  const chooseGtaVi = () => {
    select(null);
    setMode('gta-vi');
  };

  const choosePlugin = (key: string) => {
    select(key);
    if (mode === 'gta-vi') setMode('dark');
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
        <label className={styles.item}>
          <input type="radio" name="plugin-theme" checked={isGtaVi} onChange={chooseGtaVi} />
          <img src={skylineThumb} alt="" className={styles.thumb} />
          <span className={styles.name}>{t('theme.gta-vi')}</span>
          <span className={styles.meta}>{t('appearance.builtIn')}</span>
        </label>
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
