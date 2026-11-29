import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Code2, FolderOpen, RefreshCw, ShieldCheck } from 'lucide-react';
import type { CliSummary } from '@luna/shared';
import mascot from '../../assets/luna-mascot.png';
import { Button } from '../../components/Button/Button';
import styles from './Onboarding.module.css';

interface OnboardingProps {
  clis: CliSummary[];
  onPickFolder(): Promise<string | null>;
  onComplete(cliId: string, folder: string): void;
  onRefresh(): void;
}

export function Onboarding({ clis, onPickFolder, onComplete, onRefresh }: OnboardingProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [cliId, setCliId] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);

  const pickFolder = async () => {
    const selected = await onPickFolder();
    if (selected) setFolder(selected);
  };

  return (
    <main className={styles.root}>
      <section className={styles.panel} aria-labelledby="onboarding-title">
        <div className={styles.mark} aria-hidden="true">
          <img className={styles.mascot} src={mascot} alt="" />
        </div>
        <div
          className={styles.steps}
          role="progressbar"
          aria-label={t('onboarding.progress')}
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={step + 1}
        >
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className={index === step ? styles.currentStep : styles.step}
              aria-hidden="true"
            />
          ))}
        </div>

        {step === 0 && (
          <div className={styles.content}>
            <p className={styles.eyebrow}>{t('onboarding.welcome')}</p>
            <h1 id="onboarding-title" className={styles.title}>
              {t('onboarding.introTitle')}
            </h1>
            <p className={styles.description}>{t('onboarding.introBody')}</p>
            <div className={styles.features}>
              <div>
                <Code2 size={15} aria-hidden="true" />
                {t('onboarding.featureClis')}
              </div>
              <div>
                <FolderOpen size={15} aria-hidden="true" />
                {t('onboarding.featureProject')}
              </div>
              <div>
                <ShieldCheck size={15} aria-hidden="true" />
                {t('onboarding.featureApprovals')}
              </div>
            </div>
            <p className={styles.note}>{t('onboarding.privacyNote')}</p>
          </div>
        )}

        {step === 1 && (
          <div className={styles.content}>
            <h1 id="onboarding-title" className={styles.title}>
              {t('onboarding.cliTitle')}
            </h1>
            <p className={styles.description}>{t('onboarding.cliBody')}</p>
            <ul className={styles.cliList}>
              {clis.map((cli) => {
                const { detection } = cli;
                const unavailable = detection.status === 'not-installed';
                return (
                  <li key={cli.id}>
                    <button
                      type="button"
                      className={cliId === cli.id ? styles.selectedCli : styles.cli}
                      disabled={unavailable}
                      aria-pressed={cliId === cli.id}
                      onClick={() => setCliId(cli.id)}
                    >
                      <span className={styles.cliInfo}>
                        <span className={styles.cliName}>{cli.displayName}</span>
                        <span className={styles.cliStatus}>
                          {unavailable
                            ? t('onboarding.unavailable')
                            : detection.status === 'installed' && detection.auth === 'unknown'
                              ? t('onboarding.loginUnknown')
                              : detection.status === 'installed' && t(`cli.auth.${detection.auth}`)}
                        </span>
                      </span>
                      {cliId === cli.id && <Check size={16} aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            {!clis.some((cli) => cli.detection.status === 'installed') && (
              <p className={styles.note}>{t('onboarding.noClis')}</p>
            )}
            <Button variant="ghost" onClick={onRefresh}>
              <RefreshCw size={14} aria-hidden="true" />
              {t('onboarding.checkAgain')}
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className={styles.content}>
            <h1 id="onboarding-title" className={styles.title}>
              {t('onboarding.folderTitle')}
            </h1>
            <p className={styles.description}>{t('onboarding.folderBody')}</p>
            <Button onClick={() => void pickFolder()}>
              <FolderOpen size={15} aria-hidden="true" />
              {folder ?? t('onboarding.chooseFolder')}
            </Button>
          </div>
        )}

        <footer className={styles.actions}>
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              {t('onboarding.back')}
            </Button>
          )}
          {step < 2 ? (
            <Button
              variant="primary"
              disabled={step === 1 && !cliId}
              onClick={() => setStep(step + 1)}
            >
              {t('onboarding.continue')}
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!cliId || !folder}
              onClick={() => cliId && folder && onComplete(cliId, folder)}
            >
              {t('onboarding.finish')}
            </Button>
          )}
        </footer>
      </section>
    </main>
  );
}
