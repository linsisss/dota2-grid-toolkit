import { Icon } from './Common.jsx';
import { ShellTop } from '../shell/SiteShell.jsx';

// The page of a grid or a background while it loads: the same places, empty.
export default function WorkSkeleton({ label, back, all, ratio = 1193 / 593 }) {
  return <>
    <ShellTop><a className="catalog-back" href={back}><Icon name="back"/>{all}</a></ShellTop>
    <div className="work-stage is-holding" role="status" aria-label={label} style={{ '--ratio': ratio }}><span className="work-video skeleton"/></div>
    <div className="work-page" aria-hidden="true"><div className="work-head"><span className="creator-face skeleton"/><div className="work-name"><i className="skeleton"/><i className="skeleton"/></div></div></div>
  </>;
}
