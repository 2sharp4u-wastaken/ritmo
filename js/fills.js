// Tom fills: one-bar patterns that move the hands around the snare and the toms, and land on the crash.
// On an electronic kit every row is graded on its own drum (a hit on the wrong tom is a miss there and an extra
// elsewhere); on a pad or pillow the microphone only hears the timing of the whole stream.
import { gameState, gameMenu, gameStars } from './beats.js';

const ALL = [0, 1, 2, 3, 4, 5, 6, 7];
// rows top to bottom, as a drummer reads a kit chart
const ROWS = [['crash', 'קראש'], ['snare', 'סנר'], ['tom1', 'טום 1'], ['tom2', 'טום 2'], ['tom3', 'פלור'], ['kick', 'בס']];

// [short name, which 8ths each drum plays, how to play it]
const LADDER = [
  ['סנר וטום 1', { snare: [0, 1, 2, 3], tom1: [4, 5, 6, 7] }, 'ארבע מכות על הסנר, ואז ארבע על טום 1. ימין-שמאל לסירוגין, ידיים שוות.'],
  ['סנר ופלור', { snare: [0, 1, 2, 3], tom3: [4, 5, 6, 7] }, 'ארבע על הסנר, ארבע על הפלור. הפלור רחוק יותר, אז מזיזים את הגוף קצת ימינה.'],
  ['יורדים במדרגות', { snare: [0, 1], tom1: [2, 3], tom2: [4, 5], tom3: [6, 7] }, 'שתי מכות בכל תוף: סנר, טום 1, טום 2, פלור. כמו לרדת במדרגות.'],
  ['עולים במדרגות', { tom3: [0, 1], tom2: [2, 3], tom1: [4, 5], snare: [6, 7] }, 'אותו דבר הפוך: מתחילים בפלור ועולים עד הסנר.'],
  ['פינג-פונג', { snare: [0, 2, 4, 6], tom1: [1, 3], tom3: [5, 7] }, 'יד ימין נשארת על הסנר, יד שמאל קופצת: פעמיים לטום 1, פעמיים לפלור.'],
  ['נחיתה על הקראש', { crash: [0], kick: [0], snare: [2, 3], tom1: [4, 5], tom3: [6, 7] }, 'הפיל יורד מהסנר לפלור, ונוחת ב-1 על קראש ובס ביחד.'],
  ['שבטי', { tom3: [0, 2, 4, 6], kick: [0, 2, 4, 6], snare: [1, 3, 5, 7] }, 'פלור ובס ביחד על כל ספירה, סנר על כל "ו". כמו תופים של שבט.'],
  ['פיל מלא', { crash: [0], kick: [0], snare: [2], tom1: [3, 4], tom2: [5], tom3: [6, 7] }, 'קראש ובס ב-1, ואז סנר, טום 1, טום 2 ופלור. זה פיל שמתופפים מנגנים בסוף כל שורה בשיר.'],
];

export const FILLS = LADDER.map(([short, on, how], i) => ({
  id: 'fill' + (i + 1), n: i + 1, short, title: `פיל ${i + 1}: ${short}`, how,
  rows: ROWS.filter(([cls]) => on[cls]).map(([cls, name]) => ({ cls, name, on: on[cls] })),
}));
export const FILL_BY_ID = Object.fromEntries(FILLS.map(b => [b.id, b]));

export const FILL_GAME = {
  key: 'fills', kind: 'fill', items: FILLS, title: '🥁 פילים', word: 'פיל', backLabel: 'כל הפילים',
  START: 56, TARGET: 96, FLOOR: 44, counts: ['1', 'ו', '2', 'ו', '3', 'ו', '4', 'ו'], sayCount: true, dyn: 'none',
  intro: 'פיל הוא מעבר קצר על הטומים שמחבר בין חלקים בשיר. מתחילים לאט, ימין-שמאל לסירוגין, ומסתכלים על התוף הבא לפני שמגיעים אליו. ' +
    'בתופים חשמליים אני בודק גם שפגעת בתוף הנכון. על פד או כרית אני שומע רק את הזמן.',
  menuLine: (rec, played) => rec ? (played ? `ממשיכים עם פיל ${rec.n}?` : `בוא נלמד פילים! מתחילים מפיל ${rec.n}.`) : 'כל הפילים עם כוכבים! נסה להגיע לשלושה כוכבים בכולם.',
  hint: 'ספרו בקול יחד עם הספירה הגדולה. כל שורה היא תוף.',
  firstSay: 'קודם תקשיב איך הפיל נשמע, ואז תנגן איתי.',
  praise3: 'וואו! פיל של מתופף אמיתי!',
  tips: {
    kit_snare: 'הסנר פחות מדויק מהטומים. נגן לאט ותן לכל מכה בסנר לנחות בדיוק על הספירה.',
    kit_tom1: 'טום 1 לא נופל בזמן, או שפגעת בתוף אחר. הסתכל על טום 1 עוד לפני שאתה מגיע אליו.',
    kit_tom2: 'טום 2 לא נופל בזמן, או שפגעת בתוף אחר. הוא באמצע: לא טום 1 ולא הפלור.',
    kit_tom3: 'הפלור מאחר או מתפספס. הוא הכי רחוק, אז תתחיל לזוז אליו קצת מוקדם.',
    kit_crash: 'הנחיתה על הקראש לא מדויקת. הקראש והבס צריכים להישמע כמו מכה אחת, בדיוק על 1.',
    kit_kick: 'הבס לא נוחת יחד עם הידיים. תוריד את הרגל בדיוק על 1, יחד עם הקראש.',
    extra: 'שמעתי מכות עודפות. אם פגעת בתוף לא נכון, זה נספר כמכה עודפת. נגן לאט ותסתכל על התוף הבא.',
    unsteady: 'הקצב לא יציב כשעוברים בין התופים. תאט, ותשמור על אותו מרחק בין כל המכות.',
  },
  // the microphone hears one stream: every 8th where any drum plays, hands alternating
  cyc: item => ALL.filter(k => item.rows.some(r => r.on.includes(k))).map(k => ({ col: k, hand: k % 2 ? 'L' : 'R', acc: false })),
};

export const fillsMenu = (p, onExit, log) => gameMenu(FILL_GAME, p, onExit, log);
export const fillStars = p => gameStars(FILL_GAME, p);
export const fillState = (p, id) => gameState(FILL_GAME, p, id);
