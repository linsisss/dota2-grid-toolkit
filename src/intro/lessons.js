// Which lessons (src/intro/) this browser has been through.
const KEY = (name) => `gridstudio.lesson.${name}`;
export function lessonSeen(name) { try { return localStorage.getItem(KEY(name)) === 'done'; } catch { return true; } }
export function lessonDone(name) { try { localStorage.setItem(KEY(name), 'done'); } catch { /* Shown again next time. */ } }
