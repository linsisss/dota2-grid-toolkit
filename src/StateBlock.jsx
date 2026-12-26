import { useEffect } from 'react';
import { Icon } from './Icon.jsx';
import { ReportButton } from './Community.jsx';
import { rememberError } from '../scripts/community.mjs';
import { t } from '../scripts/i18n.mjs';

// A page, or a list, with nothing to show: a sign, what happened and what to do next. Every empty and failed screen of the
// site is this one block (2026-12-26); a red strip (Notice) stays for a message beside something that is still in sight.
// `error`: a failure, kept for the note «Сообщить о баге» copies, with the way to tell the chat.
export function StateBlock({ icon = 'search', title, text = '', error = '', level: Heading = 'h2', className = '', children }) {
  useEffect(() => { if (error) rememberError(error); }, [error]);
  return <section className={`catalog-empty state-block${error ? ' is-error' : ''} ${className}`.trim()} role={error ? 'alert' : undefined}>
    <Icon name={error ? 'alert' : icon} size={28}/><Heading>{title}</Heading>{(text || error) && <p>{text || error}</p>}
    {(children || error) && <div className="catalog-actions">{children}{error && <ReportButton error={error}/>}</div>}
  </section>;
}
// Something did not load: asked again with `onRetry`; `children`, the way out.
export function LoadError({ error, onRetry, level, children }) {
  return <StateBlock error={error} title={t('Не получилось загрузить')} level={level}>
    {onRetry && <button type="button" className="catalog-button primary" onClick={onRetry}><Icon name="replay"/>{t('Попробовать снова')}</button>}{children}</StateBlock>;
}
