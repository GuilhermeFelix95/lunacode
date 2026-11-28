import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './Markdown.module.css';

function CodeBlock({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const copy = (): void => {
    const text = (box.current?.querySelector('pre')?.textContent ?? '').trim();
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    });
  };
  return (
    <div ref={box} className={styles.block}>
      <button type="button" className={styles.copy} onClick={copy}>
        {copied ? t('markdown.copied') : t('markdown.copy')}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

/** Links never navigate the app window: they are shown as text with the target on hover. */
function InertLink({ href, children }: ComponentProps<'a'>) {
  return (
    <span className={styles.link} title={href}>
      {children}
    </span>
  );
}

/** Renders an agent's markdown. Raw HTML is not interpreted (react-markdown escapes it). */
export function Markdown({ text }: { text: string }) {
  return (
    <div className={styles.md}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ pre: CodeBlock, a: InertLink }}
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
