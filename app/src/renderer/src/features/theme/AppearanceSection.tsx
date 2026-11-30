import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import skylineThumb from '../../assets/themes/gta-vi/skyline.webp';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { themeKey, usePluginThemeStore } from './plugin-theme.store';
import type { ThemeMode } from './resolve-theme';
import { useThemeStore } from './theme.store';
import styles from './AppearanceSection.module.css';

const MODES: Array<{ id: ThemeMode; Icon: typeof Monitor }> = [
  { id: 'system', Icon: Monitor },
  { id: 'light', Icon: Sun },
  { id: 'dark', Icon: Moon },
];

/** Settings > Appearance: color mode segmented control and visual theme cards. */
export function AppearanceSection() {
  const { t } = useTranslation();
  const { data } = usePluginContributions();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const preset = useThemeStore((s) => s.preset);
  const setPreset = useThemeStore((s) => s.setPreset);
  const selected = usePluginThemeStore((s) => s.selected);
  const select = usePluginThemeStore((s) => s.select);
  const themes = data?.themes ?? [];
  const pluginActive = themes.some((x) => themeKey(x.pluginId, x.id) === selected)
    ? selected
    : null;
  const isGtaVi = preset === 'gta-vi' && pluginActive === null;
  const isDefault = !isGtaVi && pluginActive === null;

  const chooseDefault = () => {
    select(null);
    setPreset('luna');
  };

  const chooseGtaVi = () => {
    select(null);
    setPreset('gta-vi');
  };

  const choosePlugin = (key: string) => {
    select(key);
    setPreset('luna');
  };

  return (
    <section className={styles.section} aria-labelledby="appearance-title">
      <h2 id="appearance-title" className={styles.title}>
        {t('appearance.title')}
      </h2>

      <div className={styles.modeRow}>
        <div>
          <b className={styles.rowTitle}>{t('theme.label')}</b>
          <span className={styles.rowHint}>{t('settings.modeHint')}</span>
        </div>
        <div className={styles.seg} role="radiogroup" aria-label={t('theme.label')}>
          {MODES.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              onClick={() => setMode(id)}
            >
              <Icon size={13} strokeWidth={2} aria-hidden="true" />
              <span>{t(`theme.${id}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.grid} role="radiogroup" aria-label={t('appearance.title')}>
          <button
            type="button"
            role="radio"
            aria-checked={isDefault}
            className={styles.card}
            onClick={chooseDefault}
          >
            <div className={`${styles.preview} ${styles.previewLuna}`} aria-hidden="true">
              <div className={styles.miniSidebar}>
                <span />
                <span />
                <span />
              </div>
              <div className={styles.miniMain}>
                <span className={styles.miniBar} />
                <span className={styles.miniLine} />
                <span className={styles.miniLineShort} />
              </div>
            </div>
            <div className={styles.cardBody}>
              <span className={styles.name}>{t('appearance.default')}</span>
              <span className={styles.badge}>{t('appearance.builtIn')}</span>
            </div>
            {isDefault && (
              <span className={styles.check} aria-hidden="true">
                <Check size={12} strokeWidth={2.5} />
              </span>
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={isGtaVi}
            className={styles.card}
            onClick={chooseGtaVi}
          >
            <div className={styles.preview} aria-hidden="true">
              <img src={skylineThumb} alt="" className={styles.previewImg} />
            </div>
            <div className={styles.cardBody}>
              <span className={styles.name}>{t('theme.gta-vi')}</span>
              <span className={styles.badge}>{t('appearance.builtIn')}</span>
            </div>
            {isGtaVi && (
              <span className={styles.check} aria-hidden="true">
                <Check size={12} strokeWidth={2.5} />
              </span>
            )}
          </button>

          {themes.map((theme) => {
            const key = themeKey(theme.pluginId, theme.id);
            const active = pluginActive === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                className={styles.card}
                onClick={() => choosePlugin(key)}
              >
                <div className={`${styles.preview} ${styles.previewPlugin}`} aria-hidden="true">
                  <Palette size={22} strokeWidth={1.6} />
                </div>
                <div className={styles.cardBody}>
                  <span className={styles.name}>{theme.label}</span>
                  <span className={styles.badge}>{theme.pluginId}</span>
                </div>
                {active && (
                  <span className={styles.check} aria-hidden="true">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {isGtaVi && <p className={styles.notice}>{t('appearance.gtaViNotice')}</p>}
      {themes.length === 0 && <p className={styles.hint}>{t('appearance.none')}</p>}
    </section>
  );
}
