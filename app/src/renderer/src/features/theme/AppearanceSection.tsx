import { useTranslation } from 'react-i18next';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { themeKey, usePluginThemeStore } from './plugin-theme.store';
import styles from './AppearanceSection.module.css';

/** Settings > Appearance: the Luna default plus the themes of active plugins. */
export function AppearanceSection() {
  const { t } = useTranslation();
  const { data } = usePluginContributions();
  const selected = usePluginThemeStore((s) => s.selected);
  const select = usePluginThemeStore((s) => s.select);
  const themes = data?.themes ?? [];
  const current = themes.some((x) => themeKey(x.pluginId, x.id) === selected) ? selected : null;

  return (
    <section className={styles.section} aria-labelledby="appearance-title">
      <h2 id="appearance-title" className={styles.title}>
        {t('appearance.title')}
      </h2>
      <div className={styles.list} role="radiogroup" aria-labelledby="appearance-title">
        <label className={styles.item}>
          <input
            type="radio"
            name="plugin-theme"
            checked={current === null}
            onChange={() => select(null)}
          />
          <span className={styles.name}>{t('appearance.default')}</span>
        </label>
        {themes.map((theme) => {
          const key = themeKey(theme.pluginId, theme.id);
          return (
            <label key={key} className={styles.item}>
              <input
                type="radio"
                name="plugin-theme"
                checked={current === key}
                onChange={() => select(key)}
              />
              <span className={styles.name}>{theme.label}</span>
              <span className={styles.meta}>{theme.pluginId}</span>
            </label>
          );
        })}
      </div>
      {themes.length === 0 && <p className={styles.hint}>{t('appearance.none')}</p>}
    </section>
  );
}
