# New Year season

On December 1 – January 14 (Moscow days, `scripts/season.mjs` `isNewYear`) the site wears a New Year look and drops it by itself; nothing has to be deployed. Chosen by the owner on 24 December 2026: «Снежная поляна» for the home page and a small, unobtrusive touch elsewhere.

- **Home page** — `src/landing/Home.jsx` `Hero`, `Winter.jsx`, `home.css`. Out of season the same monitor stands without the yard (`.home-screen`).
- **Other pages** — `startSeason()` in each entry sets `data-season` / `data-lights` on `<html>` and adds the string of lights at the top edge; `src/season/season.css` puts snow on the mark. The editor and the constructor get only the snow.
- **The switch** — `src/season/SeasonSwitch.jsx`, a bulb in the headers. «Off» is kept in `localStorage['gridstudio.garland']` for every page and tab: lights out, no falling snow. With reduced motion nothing moves.

## The scene

`assets/season/yard-{off,a,b}-{1100,1600,2400}.webp` are three lightings of one render, 2 : 1: the two halves of the garland's bulbs and everything put out. `b` fades in and out over `a`, so the light on the snow changes too. The monitor's screen is transparent in all of them; the random grid of `/api/catalog/landing` lies behind it, placed by CSS with the render camera's own perspective (the frame of 25 December 2026: the monitor in the middle, its width 47 % of the scene's) (`.winter-space`, `.winter-screen`), all lengths in shares of the scene's width. A new render needs those numbers again. The heroes' portraits on the presents are Valve's.
