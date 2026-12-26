const ATTRIBUTES = ['str', 'agi', 'int', 'all'];
// What all the guesses say together: { attr, melee, speed, range, roles: { yes, no, all } }. A number is { is } once it is
// known, else what it lies between: { from, to }, either may be missing.
export function known(guesses) {
  const between = (key) => {
    const same = guesses.find((guess) => guess.hints[key] === 'same');
    if (same) return { is: same.hero[key] };
    const values = (hint) => guesses.filter((guess) => guess.hints[key] === hint).map((guess) => guess.hero[key]);
    const lower = values('higher'), upper = values('lower');
    return { from: lower.length ? Math.max(...lower) + 1 : null, to: upper.length ? Math.min(...upper) - 1 : null };
  };
  const right = guesses.find((guess) => guess.hints.attr === 'same'), wrong = new Set(guesses.map((guess) => guess.hero.attr)), left = ATTRIBUTES.filter((id) => !wrong.has(id));
  const attr = right ? right.hero.attr : left.length === 1 ? left[0] : null, [{ hero, hints }] = guesses;
  const yes = [...new Set(guesses.flatMap((guess) => guess.hints.roles.shared || []))];
  return { attr, notAttr: attr ? [] : ATTRIBUTES.filter((id) => wrong.has(id)), melee: (hero.attack === 'Melee') === (hints.attack === 'same'), speed: between('speed'), range: between('range'),
    roles: { yes, no: [...new Set(guesses.flatMap((guess) => guess.hero.roles))].filter((role) => !yes.includes(role)), all: guesses.some((guess) => guess.hints.roles.same) } };
}
