// Going to another address of the site from code: inside the site's one frame when it is there (src/site/Site.jsx),
// an ordinary load anywhere else (the editor, a page opened by itself).
let move = null;
export const setMover = (next) => { move = next; };
export const openPage = (url) => { if (move) move(url); else location.assign(url); };
