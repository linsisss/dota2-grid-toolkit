import { useEffect, useState } from 'react';
import { catalogAPI } from '../api.js';
import { keep, recall } from '../AdminParts.jsx';

// A report of «Аналитика»: while a new one loads, the last one stays (dimmed by the tab);
// one seen before is shown at once.
export function useReport(path, denied) {
  const [state, setState] = useState(() => ({ data: recall(path), error: '', busy: true }));
  useEffect(() => {
    let alive = true;
    setState((now) => ({ ...now, data: recall(path) || now.data, busy: true }));
    catalogAPI(path).then((data) => { keep(path, data); if (alive) setState({ data, error: '', busy: false }); },
      (problem) => { if (alive) { denied?.(problem); setState((now) => ({ ...now, error: problem.message, busy: false })); } });
    return () => { alive = false; };
  }, [path]);
  return state;
}
