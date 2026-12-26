import { Component } from 'react';
import { Icon } from './Icon.jsx';
import { StateBlock } from './StateBlock.jsx';
import { t } from '../scripts/i18n.mjs';

// A mistake in a page's code leaves React with nothing to draw: the visitor saw an empty dark screen. Instead the page says
// so and offers to load again. `frame`: what stands around the message, the site's menu for a page of the site; without it
// the message takes the whole window (the editor, the frame itself).
export default class PageGuard extends Component {
  state = { problem: null };
  static getDerivedStateFromError(problem) { return { problem }; }
  render() {
    const { problem } = this.state, { frame: Frame, children } = this.props;
    if (!problem) return children;
    const message = <StateBlock error={String(problem?.message || problem)} text={t('Обнови страницу. Если не поможет, напиши нам: текст ошибки уже в сообщении.')} title={t('Страница сломалась')} level="h1">
      <button type="button" className="catalog-button primary" onClick={() => location.reload()}><Icon name="replay"/>{t('Обновить страницу')}</button>
      <a className="catalog-button" href="./"><Icon name="home"/>{t('На главную')}</a></StateBlock>;
    return Frame ? <Frame>{message}</Frame> : <main className="catalog-page page-guard">{message}</main>;
  }
}
