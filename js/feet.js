// Left foot: the hi-hat pedal as an instrument. Electronic kit only: the module sends a note when the foot
// closes the hi-hat (the "chick"), which a microphone can't hear on an electronic kit.
import { gameState, gameMenu, gameStars } from './beats.js';

const Q = [0, 2, 4, 6], ANDS = [1, 3, 5, 7], ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const ROWS = [['ride', 'רייד'], ['snare', 'סנר'], ['kick', 'בס'], ['pedal', 'רגל שמאל']];

// [short name, which 8ths each limb plays, how to play it, id]
// The first two train the bass foot alone: everyone needs it, and on a kit set up for the other hand it is the weaker foot.
const BASS = [
  ['בס לבד', { kick: Q }, 'רגל ימין על הבס, על כל ספירה. העקב למעלה, והמקל של הפדל חוזר מהתוף אחרי כל מכה.', 'kick1'],
  ['בס ב-1, 3 ו"ו"', { kick: [0, 3, 4, 7] }, 'רגל ימין לבד: 1, 2-ו, 3, 4-ו. כמו בהרבה מקצבי רוק. לאט ובשקט.', 'kick2'],
];
const LADDER = [
  ['רגל שמאל לבד', { pedal: Q }, 'העקב על הרצפה. לוחצים עם קדמת כף הרגל וסוגרים את ההיי-האט על כל ספירה.'],
  ['רגל שמאל ב-2 וב-4', { pedal: [2, 6] }, 'סוגרים את ההיי-האט רק ב-2 וב-4, כמו מחיאת כפיים בשיר.'],
  ['שתי רגליים', { kick: [0, 4], pedal: [2, 6] }, 'רגל ימין על הבס ב-1 וב-3, רגל שמאל על ההיי-האט ב-2 וב-4. כמו ללכת.'],
  ['בס על כל ספירה', { kick: Q, pedal: [2, 6] }, 'הבס על כל ספירה, ורגל שמאל מצטרפת ב-2 וב-4.'],
  ['רגל שמאל על ה"ו"', { kick: Q, pedal: ANDS }, 'הבס על המספרים, ההיי-האט על כל "ו". הרגליים מתחלפות כמו ידיים.'],
  ['רוק עם רגל שמאל', { ride: ALL, snare: [2, 6], kick: [0, 4], pedal: [2, 6] }, 'מקצב רוק על הרייד, ורגל שמאל סוגרת את ההיי-האט ב-2 וב-4 יחד עם הסנר.'],
  ['רוק, רגל על כל ספירה', { ride: ALL, snare: [2, 6], kick: [0, 4], pedal: Q }, 'אותו מקצב רוק, ורגל שמאל על כל ספירה.'],
  ['רוק, רגל על ה"ו"', { ride: Q, snare: [2, 6], kick: [0, 4], pedal: ANDS }, 'רייד ברבעים, ורגל שמאל על כל "ו", בין המכות של הידיים. האתגר הכי גדול!'],
];

export const FEET = [...BASS, ...LADDER.map((l, i) => [...l, 'foot' + (i + 1)])].map(([short, on, how, id], i) => ({
  id, n: i + 1, short, title: `${i + 1}. ${short}`, how,
  rows: ROWS.filter(([cls]) => on[cls]).map(([cls, name]) => ({ cls, name, on: on[cls] })),
}));
export const FOOT_BY_ID = Object.fromEntries(FEET.map(b => [b.id, b]));

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;

export const FOOT_GAME = {
  key: 'feet', kind: 'foot', items: FEET, title: '👟 רגליים', word: 'תרגיל', backLabel: 'כל התרגילים', kitOnly: true,
  START: 56, TARGET: 92, FLOOR: 44, counts: ['1', 'ו', '2', 'ו', '3', 'ו', '4', 'ו'], sayCount: true, dyn: 'none',
  intro: 'קודם הבס לבד, ואז רגל שמאל על ההיי-האט: כשלוחצים על הפדל, שתי המצילות נסגרות ומשמיעות "צ\'יק". ' +
    'כשהרגל מנגנת את ההיי-האט, יד ימין עוברת לרייד. עובד רק בתופים חשמליים, כי המודול שולח לי כל לחיצה על הפדל.',
  menuLine: (rec, played) => rec ? (played ? `ממשיכים עם תרגיל ${rec.n}?` : `בוא נלמד את הרגליים לנגן! מתחילים מתרגיל ${rec.n}.`) : 'כל התרגילים עם כוכבים! נסה להגיע לשלושה כוכבים בכולם.',
  hint: 'ספרו בקול יחד עם הספירה הגדולה. השורה "בס" היא רגל ימין, והשורה "רגל שמאל" היא פדל ההיי-האט.',
  firstSay: 'קודם תקשיב, ואז תנגן איתי. לאט, ולספור בקול.',
  praise3: 'וואו! ארבע גפיים עובדות ביחד!',
  // a hand on the hi-hat pad instead of the ride counts too; the pedal row is only the hi-hat pedal
  accept: { ride: ['ride', 'hat', 'crash'], snare: ['snare'], kick: ['kick'], pedal: ['pedal'] },
  tips: {
    kit_pedal: 'רגל שמאל פחות מדויקת. נגן רק אותה כמה פעמים, לאט, עם העקב על הרצפה, ואז תוסיף את השאר.',
    kit_kick: 'הבס פחות מדויק. ספור בקול ותן לרגל ימין לנחות בדיוק על הספירה.',
    kit_snare: 'הסנר לא נופל בדיוק. תכה בסנר בדיוק על "2" ועל "4", יחד עם רגל שמאל.',
    kit_ride: 'יד ימין על הרייד לא יציבה. נגן אותה לבד כמה פעמים, ואז תוסיף את הרגליים.',
    footLate: 'רגל שמאל מאחרת אחרי השאר. תסגור את ההיי-האט בדיוק על הספירה.',
    footEarly: 'רגל שמאל ממהרת. תחכה לספירה, ורק אז תלחץ.',
    extra: 'שמעתי מכות עודפות. אם הרגל נחה על הפדל, תרים אותה קצת בין הלחיצות.',
    unsteady: 'הקצב לא יציב. תאט, תספור בקול "1 ו 2 ו", ותנגן בשקט.',
  },
  cyc: item => ALL.filter(k => item.rows.some(r => r.on.includes(k))).map(k => ({ col: k, hand: 'R', acc: false })),
  // does the left foot land later or earlier than the rest of the kit?
  analyze: (round, m) => {
    const off = f => round.notes.filter(n => f(n) && n.match).map(n => n.match.off);
    const foot = off(n => n.row === 'pedal'), rest = off(n => n.row && n.row !== 'pedal');
    if (foot.length < 4 || rest.length < 4) return;
    const d = avg(foot) - avg(rest);
    m.dyn.footVsRest = +d.toFixed(4);
    const lim = Math.max(0.018, round.iv * 0.06);
    if (d > lim) m.weak.unshift('footLate'); else if (d < -lim) m.weak.unshift('footEarly');
  },
};

export const feetMenu = (p, onExit, log) => gameMenu(FOOT_GAME, p, onExit, log);
export const feetStars = p => gameStars(FOOT_GAME, p);
export const footState = (p, id) => gameState(FOOT_GAME, p, id);
