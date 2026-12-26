// What the home page must not show by itself: a random grid on its monitor or a tile of the week with swearing in the
// title or drawn on the canvas. The works stay in the workshop as they are; an admin can also keep any grid off the
// home page (works.featured = -1, «Не показывать на главной»).
const ROOTS = '(?<!стра|пси)ху[йяеёию]|пизд|(?<![а-я])бля[дт]|выеб|въеб|заеб|наеб|отъеб|подъеб|проеб|разъеб|съеб|уеб[аиок]|долбоеб|мудак|мудил|залуп|пидор|пидар|гандон|ебан|ебат|ебал|ебло|ебуч';
const IN_TEXT = new RegExp(`${ROOTS}|(?<![а-я])(?:бля|сук[аи]|еб(?:и|у|ет|ут|ись)?)(?![а-я])|(?<![a-z])(?:fuck|shit|bitch|cunt|nigg|faggot|whore|pussy)`, 'iu');
// Letters in a row with no spaces between them: only roots no other words make when they meet.
const IN_ROW = new RegExp(`${ROOTS.replace('ху[йяеёию]', 'ху[йя]')}|fuck|bitch|nigger`, 'iu');
// Latin letters drawn in place of the Cyrillic ones that look the same.
const TWINS = { a: 'а', b: 'в', c: 'с', e: 'е', ё: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' };
const cyrillic = (text) => text.toLowerCase().replace(/[abcehkmoptxyё]/g, (letter) => TWINS[letter]);
const rude = (text, words) => words.test(text) || words.test(cyrillic(text));

export const rudeText = (text) => rude(String(text || ''), IN_TEXT);

// Words are drawn as whole lines (one category) or letter by letter: the letters of a line stand at one height.
const LINE = 8;
export function rudeGrid(grid) {
  const lines = new Map();
  for (const { category_name: name = '', x_position: x = 0, y_position: y = 0 } of grid?.configs?.[0]?.categories || []) {
    const text = String(name).trim();
    if (text.length > 2) { if (rudeText(text)) return true; }
    else if (/^\p{L}{1,2}$/u.test(text)) { const at = Math.round(y / LINE); if (!lines.has(at)) lines.set(at, []); lines.get(at).push([x, text]); }
  }
  for (const [at, letters] of lines) {
    // A line may fall between two steps of the ruler: with the next one it is whole.
    const row = [...letters, ...(lines.get(at + 1) || [])].sort((a, b) => a[0] - b[0]).map(([, text]) => text).join('');
    if (row.length > 2 && rude(row, IN_ROW)) return true;
  }
  return false;
}
