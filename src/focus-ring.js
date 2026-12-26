// The frame around what is in focus is for the keyboard only (2026-12-26): browsers also draw it after a window closes, a list
// opens or a script moves the focus. <html data-keys> is there from the first Tab until the mouse or a finger is used; every
// rule that draws such a frame starts with :root[data-keys] (tests/focus-frames.test.cjs). Alt+Tab is not a Tab.
const root = document.documentElement;
addEventListener('keydown', (event) => { if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) root.dataset.keys = ''; }, true);
addEventListener('pointerdown', () => { delete root.dataset.keys; }, true);
