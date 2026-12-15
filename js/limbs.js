// Hand and foot: a ladder of exercises for playing snare (hand) and bass drum (foot) together.
// Built on the usual advice for limb independence: go slow and quiet, count out loud, give the foot
// its own spotlight (more notes than the hand), and train the foot like a hand (singles, doubles, paradiddles).
import { gameState, gameMenu, gameStars } from './beats.js';

const H = 'snare', F = 'kick';
const Q = [0, 2, 4, 6], ANDS = [1, 3, 5, 7], ALL = [0, 1, 2, 3, 4, 5, 6, 7];
// [short name, hand slots, foot slots, how to play it, which loudness check makes sense]
const LADDER = [
  ['רגל לבד', [], Q, 'רק הרגל, על כל ספירה. העקב למטה, מכה קטנה ושקטה.'],
  ['רגל, יד, רגל, יד', [2, 6], [0, 4], 'רגל ב-1 וב-3, יד ב-2 וב-4. זה הבסיס של כל מקצב רוק.'],
  ['ביחד', Q, Q, 'יד ורגל באותו רגע בדיוק, על כל ספירה. שיישמע כמו מכה אחת.'],
  ['יחידים: יד-רגל', Q, ANDS, 'יד על המספרים, רגל על ה"ו". כמו יד ימין ויד שמאל, רק עם הרגל.'],
  ['יחידים: רגל-יד', ANDS, Q, 'עכשיו הפוך: רגל על המספרים, יד על ה"ו".'],
  ['יד בשמיניות, רגל ברבעים', ALL, Q, 'היד על כל ספירה וכל "ו", הרגל רק על המספרים, ביחד עם היד.'],
  ['זוגות: יד-יד-רגל-רגל', [0, 1, 4, 5], [2, 3, 6, 7], 'שתי מכות ביד ואז שתיים ברגל. המכה השנייה ברגל חזקה כמו הראשונה.', 'doubles'],
  ['הרגל בזרקור', Q, ALL, 'עכשיו הרגל עושה יותר: הרגל על כל ספירה וכל "ו", היד רק על המספרים.'],
  ['פאראדידל: יד-רגל-יד-יד', [0, 2, 3, 5], [1, 4, 6, 7], 'יד רגל יד יד, רגל יד רגל רגל. לאט, ולספור בקול.', 'doubles'],
  ['יד בשמיניות, רגל 1, 3, 3ו', ALL, [0, 4, 5], 'היד לא עוצרת, הרגל מוסיפה מכה על ה"ו" אחרי 3.'],
  ['יד בשמיניות, רגל על ה"ו"', ALL, [0, 3, 4, 7], 'הרגל על 1 ועל ה"ו" אחרי 2, וגם על 3 ועל ה"ו" אחרי 4. היד ממשיכה בלי לעצור.'],
  ['פאראדידל: רגל-יד-רגל-רגל', [1, 4, 6, 7], [0, 2, 3, 5], 'רגל יד רגל רגל, יד רגל יד יד. האתגר הכי גדול!', 'doubles'],
];

export const LIMBS = LADDER.map(([short, hand, foot, how, dyn], i) => ({
  id: 'limb' + (i + 1), n: i + 1, short, title: `יד ורגל ${i + 1}: ${short}`, how, dyn: dyn || (hand.length ? 'none' : 'all'),
  rows: [{ cls: H, name: 'יד', on: hand }, { cls: F, name: 'רגל', on: foot }],
}));
export const LIMB_BY_ID = Object.fromEntries(LIMBS.map(b => [b.id, b]));

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;

export const LIMB_GAME = {
  key: 'limbs', kind: 'limb', items: LIMBS, title: '🦶 יד ורגל', word: 'תרגיל', backLabel: 'כל התרגילים',
  START: 50, TARGET: 80, FLOOR: 40, counts: ['1', 'ו', '2', 'ו', '3', 'ו', '4', 'ו'], sayCount: true,
  intro: 'יד על הסנר, רגל על הבס. המוח רגיל להזיז יד ורגל ביחד, ולרגל יש פחות שליטה עדינה מהיד, אז זה קשה בהתחלה, וזה בסדר. ' +
    'מתחילים לאט ובשקט, וסופרים בקול "1 ו 2 ו 3 ו 4 ו".',
  introHTML: `<details class="card col posture"><summary><b>🪑 איך יושבים נכון</b></summary>
    <ul class="small">
      <li>יושבים לא קרוב מדי לתופים, כך שהירכיים יורדות קצת כלפי מטה, ולא עולות למעלה.</li>
      <li>הברך פתוחה קצת יותר מזווית ישרה, והרגל מונחת על הפדל בזווית נוחה (לא מתוחה ולא מכווצת).</li>
      <li>הגב ישר, הכתפיים רפויות, והרגל השנייה יציבה על הרצפה.</li>
      <li>מנגנים בשקט: מכות קטנות קלות יותר לשליטה מאשר מכות חזקות.</li>
      <li>אין תופים? אפשר לנגן עם יד על כרית או פד ורגל על הרצפה, אבל המיקרופון צריך לשמוע גם את הרגל.</li>
    </ul></details>`,
  menuLine: (rec, played) => rec ? (played ? `ממשיכים עם תרגיל ${rec.n}?` : `בוא נלמד את היד והרגל לעבוד ביחד! מתחילים מתרגיל ${rec.n}, לאט ובשקט.`) : 'כל התרגילים עם כוכבים! נסה להגיע לשלושה כוכבים בכולם.',
  hint: 'ספרו בקול יחד עם הספירה הגדולה. כתום = יד, כחול = רגל.',
  firstSay: 'קודם תקשיב, ואז תנגן איתי. לאט ובשקט, ולספור בקול.',
  praise3: 'וואו! היד והרגל עובדות ביחד!',
  // on an electronic kit the hand may play any hand drum, the foot plays the bass drum
  accept: { snare: ['snare', 'tom', 'hat', 'ride', 'crash'], kick: ['kick'] },
  tips: {
    kit_snare: 'היד פחות מדויקת מהרגל. ספור בקול, ותן ליד לנחות בדיוק על הספירה.',
    kit_kick: 'הרגל פחות מדויקת מהיד. נגן לאט ותן לרגל לנחות בדיוק על הספירה.',
    footLate: 'הרגל מאחרת קצת אחרי היד. תוריד את הרגל בדיוק על הספירה, יחד עם היד.',
    footEarly: 'הרגל ממהרת לפני היד. תחכה לספירה, ותן לרגל ולתוף להיפגש בדיוק בזמן.',
    extra: 'שמעתי מכות כפולות. כשהיד והרגל מנגנות ביחד, שינחתו בדיוק באותו רגע, כמו מכה אחת.',
    double: 'המכה השנייה בזוג חלשה. תן לה להישמע חזק כמו הראשונה.',
    uneven: 'נסה שכל המכות יישמעו באותה עוצמה, שקט ונעים.',
    unsteady: 'הקצב לא יציב. תאט, תספור בקול "1 ו 2 ו", ותנגן בשקט.',
  },
  // only the 8ths where something plays; R = hand only, L = foot only, B = both together
  cyc: item => {
    const [h, f] = item.rows;
    return [0, 1, 2, 3, 4, 5, 6, 7].filter(k => h.on.includes(k) || f.on.includes(k))
      .map(k => ({ col: k, hand: h.on.includes(k) && f.on.includes(k) ? 'B' : h.on.includes(k) ? 'R' : 'L', acc: false }));
  },
  // does the foot land later or earlier than the hand? (only strokes played by one limb alone)
  analyze: (round, m) => {
    const off = hand => round.notes.filter(n => n.hand === hand && n.match).map(n => n.match.off);
    const h = off('R'), f = off('L');
    if (h.length < 4 || f.length < 4) return;
    const d = avg(f) - avg(h);
    m.dyn.footVsHand = +d.toFixed(4);
    const lim = Math.max(0.018, round.iv * 0.06);
    if (d > lim) m.weak.unshift('footLate'); else if (d < -lim) m.weak.unshift('footEarly');
  },
};

export const limbState = (p, id) => gameState(LIMB_GAME, p, id);
export const limbsMenu = (p, onExit, log) => gameMenu(LIMB_GAME, p, onExit, log);
export const limbStars = p => gameStars(LIMB_GAME, p);
