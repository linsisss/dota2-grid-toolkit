// «Опубликовать» on a file outside the editor (src/catalog/FirstPublication.jsx): the editor, a document of its own, opens
// that file with its publishing window, once.
export const SHARE_FLAG = 'gridstudio.openShare';
export const takeShareFlag = (id) => { try { const asked = sessionStorage.getItem(SHARE_FLAG) === id; sessionStorage.removeItem(SHARE_FLAG); return asked; } catch { return false; } };
