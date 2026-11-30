import {
  isValidElement,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './Markdown.module.css';

function codeLanguage(children: ReactNode): string | null {
  if (!isValidElement<{ className?: string }>(children)) return null;
  const match = /language-([^\s]+)/.exec(children.props.className ?? '');
  return match?.[1] ?? null;
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const lang = codeLanguage(children);
  const copy = (): void => {
    const text = (box.current?.querySelector('pre')?.textContent ?? '').trim();
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    });
  };
  return (
    <div ref={box} className={styles.block}>
      <div className={styles.blockBar}>
        {lang && <span className={styles.lang}>{lang}</span>}
        <button type="button" className={styles.copy} onClick={copy}>
          {copied ? t('markdown.copied') : t('markdown.copy')}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

/** Renders an agent's markdown. Raw HTML is not interpreted. `codeSpan` replaces single-line inline code. */
export function Markdown({
  text,
  codeSpan: CodeSpan,
  onLink,
}: {
  text: string;
  codeSpan?: ComponentType<{ text: string }>;
  onLink?: (href: string) => void;
}) {
  const link = ({ href, children }: ComponentProps<'a'>) => {
    if (onLink && href) {
      return (
        <button type="button" className={styles.linkBtn} title={href} onClick={() => onLink(href)}>
          {children}
        </button>
      );
    }
    return (
      <span className={styles.link} title={href}>
        {children}
      </span>
    );
  };
  const code = ({ className, children }: ComponentProps<'code'>) => {
    const raw = typeof children === 'string' ? children : '';
    if (CodeSpan && !className && raw && !raw.includes('\n')) return <CodeSpan text={raw} />;
    return <code className={className}>{children}</code>;
  };
  return (
    <div className={styles.md}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ pre: CodeBlock, a: link, code }}
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
