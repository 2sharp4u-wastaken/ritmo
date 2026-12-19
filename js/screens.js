// Onboarding, profile picker, home (journey), parents' area.
import { audio, DRUM_HE } from './audio.js';
let kitOff = null;
import { SKILLS, UNITS, BELTS, SKILL_BY_ID } from './curriculum.js';
import { planSession, targetOf, startOf } from './coach.js';
import { TIPS } from './grader.js';
import * as store from './store.js';
import { render, coachHTML, say, mood, $, $$, esc, toast, setMirror, confirmBox, setVoice, hasHebrewVoice, hebrewVoices, voiceChoiceName, chooseVoice, voiceTest, stickHTML } from './ui.js';
import { calibrationFlow, ensureMic, micErrorHTML } from './calib.js';
import { runSession, STEP_ICON, STEP_NAME } from './session.js';
import { BEATS, BEAT_BY_ID, beatState, beatsMenu, ROCK, openItem } from './beats.js';
import { LIMBS, LIMB_BY_ID, limbState, limbsMenu, limbStars, LIMB_GAME } from './limbs.js';
import { FILLS, FILL_BY_ID, fillState, fillsMenu, fillStars, FILL_GAME } from './fills.js';
import { FEET, FOOT_BY_ID, footState, feetMenu, feetStars, FOOT_GAME } from './feet.js';
import { LEVELS, LEVEL_BY_ID, levelState, recorderMenu, recorderStars } from './recorder.js';
import { APP_VERSION, newerVersion, showUpdateBar } from './version.js';

const AVATARS = ['🦊', '🐯', '🐼', '🦁', '🐸', '🐙', '🦖', '🐧'];

export function route() {
  const p = store.active();
  mirror(p);
  if (!store.all().length) return onboarding();
  if (!p) return picker();
  // drummers set up before these options: ask once (the kit's setup is asked once per device)
  if (p.onboarded && p.settings.lefty == null) return askHand(p).then(route);
  if (p.onboarded && p.settings.surface === 'kit' && !store.kitSide()) return askKit().then(route);
  setVoice({ on: p.settings.voice, rate: p.settings.voiceRate });
  audio.setVolume(p.settings.volume ?? 0.9);
  if (!p.onboarded) return onboarding(p);
  home();
}

// ---------- profile picker ----------
// Two separate things: the drummer is right- or left-handed (which hand leads), and the electronic kit is set up
// one way for everyone on this device (which foot plays the bass, which side the toms and hi-hat are on).
const mirror = p => { const m = store.mirrorOf(p); setMirror(m.hands, m.feet); };
const HAND_OPTS = [
  ['right', '🫱', 'ימני', 'יד ימין מובילה'],
  ['left', '🫲', 'שמאלי', 'יד שמאל מובילה'],
];
const KIT_OPTS = [
  ['right', '➡️', 'סידור רגיל (ימני)', 'בס ברגל ימין, היי-האט בצד שמאל'],
  ['left', '⬅️', 'סידור שמאלי', 'בס ברגל שמאל, היי-האט בצד ימין'],
];
async function askHand(p, name = p.name) {
  setMirror(false);
  const v = await choose(`${name}, איך אתה מתופף?`, HAND_OPTS, 'ימני או שמאלי?', true);
  p.settings.lefty = v === 'left'; store.save();
}
async function askKit() {
  setMirror(false);
  const v = await choose('איך מסודרים התופים החשמליים? (שואלים פעם אחת, לכל השחקנים במכשיר הזה)', KIT_OPTS, 'איך מסודרים התופים?', true);
  store.setKitSide(v);
}

function picker() {
  setMirror(false);
  render(`${coachHTML('מי מתופף היום?', true)}
    <div class="choice">${store.all().map(p => `<button data-id="${p.id}"><span class="em">${p.avatar}</span>${esc(p.name)}<small>${esc(BELTS[store.beltIndex(p)].name)}</small></button>`).join('')}
      <button data-new="1"><span class="em">➕</span>מתופף חדש</button></div>`);
  $$('[data-id]').forEach(b => b.onclick = () => { store.setActive(b.dataset.id); route(); });
  $('[data-new]').onclick = () => onboarding();
}

// ---------- onboarding ----------
async function onboarding(existing, backTo = null) {
  wizardCancel(store.all().some(x => x.onboarded && x.id !== existing?.id), backTo);
  const draft = existing ? null : { name: '', avatar: AVATARS[0], surface: 'pad', headphones: false };
  // 1. hello (first gesture unlocks audio and speech)
  if (!existing) {
    render(`${coachHTML('שלום! אני ריתמו, המאמן שלך לתיפוף.', true)}
      <div class="card col center"><h1>ריתמו</h1><p>מאמן תיפוף שמקשיב לך, בודק אותך ומלמד צעד אחר צעד עד הפרדידל.</p>
      <div class="row" style="justify-content:center"><button class="btn primary huge" id="hi">שלום ריתמו! 👋</button></div></div>`);
    await new Promise(r => $('#hi').onclick = r);
    await audio.init();
    say('שלום! אני ריתמו, המאמן שלך. נעים להכיר!', { mood: 'cheer' });
    // 2. name + avatar
    render(`${coachHTML('איך קוראים לך?')}
      <div class="card col"><label for="nm"><h3>השם שלך</h3></label><input id="nm" class="field" maxlength="14" autocomplete="off" placeholder="השם שלך">
      <h3>בחר דמות</h3><div class="avatars">${AVATARS.map((a, i) => `<button data-av="${a}" class="${i ? '' : 'sel'}" aria-label="דמות ${i + 1}">${a}</button>`).join('')}</div>
      <div><button class="btn primary" id="next" disabled>הלאה</button></div></div>`);
    say('איך קוראים לך? ותבחר דמות.');
    const nm = $('#nm'); nm.focus();
    nm.oninput = () => { $('#next').disabled = !nm.value.trim(); };
    $$('[data-av]').forEach(b => b.onclick = () => { $$('[data-av]').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); draft.avatar = b.dataset.av; });
    await new Promise(r => $('#next').onclick = r);
    draft.name = nm.value.trim();
    // 3. surface
    draft.surface = await choose(`על מה אתה מתופף, ${draft.name}?`, [
      ['pad', '🥁', 'פד אימון', 'המקל קופץ בחזרה'],
      ['pillow', '🛋️', 'כרית או ספר', 'המקל לא קופץ, מחזק ידיים'],
      ['kit', '🎛️', 'תופים חשמליים', 'מחוברים למחשב בכבל USB'],
    ], 'על מה אתה מתופף?');
    // 3b. right- or left-handed
    draft.lefty = (await choose(`${draft.name}, איך אתה מתופף?`, HAND_OPTS, 'ימני או שמאלי?', true)) === 'left';
    // 4. headphones (an electronic kit plays into its own headphones and doesn't need the mic)
    draft.headphones = draft.surface === 'kit' ? false : (await choose('יש אוזניות?', [
      ['no', '🔈', 'בלי אוזניות', 'הטיק-טק מהרמקול'],
      ['yes', '🎧', 'עם אוזניות', 'מדויק יותר, מומלץ'],
    ], 'יש לך אוזניות? עם אוזניות אני שומע אותך יותר טוב.')) === 'yes';
    existing = store.create(draft.name, draft.avatar);
    existing.settings.surface = draft.surface; existing.settings.headphones = draft.headphones; existing.settings.lefty = draft.lefty; store.save();
    if (draft.surface === 'kit' && !store.kitSide()) await askKit();
    mirror(existing);
  }
  const p = existing;
  // 5. parents: microphone, or the electronic kit
  const kit = p.settings.surface === 'kit';
  render(`${coachHTML('עכשיו צריך עזרה קטנה מאבא או אמא.')}
    ${kit ? `<div class="card col"><h3>להורים: חיבור התופים</h3>
    <p>חברו את מודול התופים למחשב בכבל USB והדליקו אותו. ריתמו מקבל מהתופים כל מכה: איזה תוף, מתי ובאיזו עוצמה. לא צריך מיקרופון ולא כיול.</p>
    <p class="muted small">עובד ב-Chrome או Edge במחשב (Mac או Windows). הדפדפן יבקש אישור ל"מכשירי MIDI".</p>
    <div id="micErr"></div><div><button class="btn primary" id="mic">חיבור לתופים</button></div></div>` : `<div class="card col"><h3>להורים: גישה למיקרופון</h3>
    <p>ריתמו מקשיב למכות דרך המיקרופון כדי לבדוק דיוק, יציבות ועוצמה. הצליל מעובד רק במכשיר הזה ולא נשמר או נשלח לשום מקום.</p>
    <p class="muted small">הדפדפן יבקש אישור. אחר כך נעשה כיול קצר של דקה.</p>
    <div id="micErr"></div><div><button class="btn primary" id="mic">אפשר מיקרופון</button></div></div>`}`);
  say('עכשיו צריך עזרה קטנה מאבא או אמא, כדי שאוכל לשמוע אותך.');
  for (;;) {
    await new Promise(r => $('#mic').onclick = r);
    const r = await ensureMic(p);
    if (r.ok) break;
    $('#micErr').innerHTML = micErrorHTML(r.reason);
  }
  await calibrationFlow(p);
  p.onboarded = true; store.save(); wizardCancel(false);
  render(`${coachHTML('', true)}<div class="card col center"><h2>מוכנים!</h2><p>כל יום אימון קצר. אני מחליט מה לתרגל, ואתה רק מתופף.</p>
    <div class="row" style="justify-content:center"><button class="btn primary huge" id="go">לאימון הראשון</button></div></div>`);
  say(`מוכנים, ${p.name}! כל יום אימון קצר. אני מחליט מה מתרגלים, ואתה רק מתופף.`, { mood: 'cheer' });
  await new Promise(r => $('#go').onclick = r);
  runSession(p, home);
}
// The wizard's ✕ button, shown only when there's another drummer to go back to. It sits outside #app so the
// calibration screens keep it too, and it reloads so the mic and any calibration step still running stop.
function wizardCancel(on, backTo) {
  const b = $('#wizCancel'); b.hidden = !on; document.body.classList.toggle('wiz', on);
  b.onclick = () => { const p = store.active(); if (p && !p.onboarded) store.remove(p.id); store.setActive(backTo); location.reload(); };
}
function choose(title, opts, line, nomirror = false) {
  render(`${coachHTML(title)}<div class="choice"${nomirror ? ' data-nomirror' : ''}>${opts.map(([v, em, t, s]) => `<button data-v="${v}"><span class="em">${em}</span>${t}<small>${s}</small></button>`).join('')}</div>`);
  say(line);
  return new Promise(res => $$('[data-v]').forEach(b => b.onclick = () => res(b.dataset.v)));
}

// ---------- links into a game ----------
// #go=<game>/<item>, e.g. #go=fills/fill3: the practice notebook's QR codes open that exercise after the drummer is picked.
const LINK_GAMES = { beats: ROCK, limbs: LIMB_GAME, fills: FILL_GAME, feet: FOOT_GAME };
function takeLink() {
  const m = location.hash.match(/^#go=(\w+)\/(\w+)$/); if (!m) return null;
  window.history.replaceState(null, '', location.pathname + location.search); // window.: this module has its own history()
  return { G: LINK_GAMES[m[1]], id: m[2] };
}

// ---------- home ----------
export function home() {
  const p = store.active(); if (!p) return route();
  const plan = planSession(p), belt = BELTS[store.beltIndex(p)], cur = store.allDone(p) ? null : store.currentSkill(p);
  const today = p.lastSessionDay === store.dayKey();
  const items = plan.filter(s => !['greet', 'miccheck', 'summary'].includes(s.type));
  const est = Math.max(3, Math.round(p.settings.sessionMin));
  const st = cur ? store.skillState(p, cur.id) : null;
  const line = !cur ? `אתה חגורה שחורה, ${p.name}! עכשיו שומרים על הכושר.` :
    today ? `כבר התאמנת היום, ${p.name}. רוצה עוד?` :
    st.rounds === 0 ? `היי ${p.name}! היום מתחילים משהו חדש: ${cur.title}.` :
    `היי ${p.name}! ממשיכים עם ${cur.title}. אתה ב-${st.bpm || startOf(p, cur)} מתוך ${targetOf(p, cur)}.`;
  // daily goal: minutes played today (any game) out of the session length the parents chose
  const goal = p.settings.sessionMin * 60, done = (p.days || {})[store.dayKey()] || 0, frac = Math.min(1, done / goal);
  const C = 2 * Math.PI * 34;
  const week = Array.from({ length: 7 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() - 6 + k); const key = store.dayKey(d);
    return { on: ((p.days || {})[key] || 0) >= 60, today: k === 6, name: 'אבגדהוש'[d.getDay()] }; });
  const games = [
    ['beats', '🎸', 'מקצבי רוק', `${BEATS.length} מקצבים`, BEATS.reduce((a, b) => a + beatState(p, b.id).stars, 0), BEATS.length * 3, 'g-rock'],
    ['limbs', '🦶', 'יד ורגל', `${LIMBS.length} תרגילים`, limbStars(p), LIMBS.length * 3, 'g-limbs'],
    ['fills', '🥁', 'פילים', `${FILLS.length} פילים`, fillStars(p), FILLS.length * 3, 'g-fills'],
    // the hi-hat pedal is heard only through an electronic kit
    ...(p.settings.surface === 'kit' ? [['feet', '👟', 'רגליים', `${FEET.length} תרגילים`, feetStars(p), FEET.length * 3, 'g-feet']] : []),
    ['recorder', '🎵', 'חלילית', `${LEVELS.length} שלבים`, recorderStars(p), LEVELS.length * 3, 'g-rec'],
  ];
  render(`
    <div class="topbar">
      <button class="avatar" id="who" aria-label="החלפת מתופף">${p.avatar}</button>
      <div class="grow"><h3>${esc(p.name)}</h3><span class="belt" style="background:${belt.color};color:${belt.ink}"><i style="background:${belt.color}"></i>${esc(belt.name)}</span></div>
      <span class="chip" title="נקודות">⭐ ${p.xp}</span>
      <span class="chip" title="ימים ברצף">🔥 ${store.streakAlive(p)}</span>
    </div>
    ${coachHTML(line, true)}
    ${store.weakBass(p) && !p.settings.openInfo ? `<div class="card col openinfo" id="openInfo" data-nomirror><h3>${p.settings.lefty ? '🫲 שמאלי על תופים בסידור ימני' : '🫱 ימני על תופים בסידור שמאלי'}</h3>
      <p class="small">${p.settings.lefty
        ? 'יד שמאל מובילה ומגיעה להיי-האט שבצד שמאל בלי להצליב ידיים. זה נקרא <b>נגינה פתוחה</b>, והרבה מתופפים מעדיפים אותה. הבס ברגל ימין, שהיא הרגל החלשה שלך.'
        : 'יד ימין מובילה ומגיעה להיי-האט שבצד ימין בלי להצליב ידיים. זה נקרא <b>נגינה פתוחה</b>, והרבה מתופפים מעדיפים אותה. הבס ברגל שמאל, שהיא הרגל החלשה שלך.'}
      ריתמו מתאים את עצמו: ההוראות לידיים לפי היד שלך, ההוראות לרגליים ולצדדים לפי התופים. מקצבים עם בס מתחילים קצת יותר לאט, ובמשחק <b>"רגליים"</b> יש תרגילי בס לבד לחיזוק הרגל.</p>
      <div><button class="btn" id="openOk">הבנתי 👍</button></div></div>` : ''}
    <div class="card today">
      <svg class="goal" viewBox="0 0 84 84" aria-label="יעד יומי"><circle cx="42" cy="42" r="34" class="bg"/><circle cx="42" cy="42" r="34" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}" transform="rotate(-90 42 42)"/>
        <text x="42" y="40" text-anchor="middle" class="n">${Math.floor(done / 60)}</text><text x="42" y="56" text-anchor="middle" class="u">מתוך ${p.settings.sessionMin}</text></svg>
      <div class="grow col" style="gap:6px"><b>${frac >= 1 ? 'היעד היומי הושלם! 🎉' : 'היעד של היום: ' + p.settings.sessionMin + ' דקות נגינה'}</b>
        <div class="week">${week.map(d => `<span class="${d.on ? 'on' : ''} ${d.today ? 'td' : ''}"><i>${d.on ? '🔥' : ''}</i>${d.name}</span>`).join('')}</div></div>
    </div>
    <div class="card col hero">
      <div class="row"><span class="heroic">🥁</span><div class="grow"><h2>${today ? 'עוד אימון תיפוף?' : 'אימון התיפוף של היום'}</h2><span class="small">כ-${est} דקות · המאמן בוחר מה לתרגל</span></div></div>
      <div class="plan">${items.map((s, k) => `${k ? '<span class="dash"></span>' : ''}<div class="st"><span class="ic">${STEP_ICON[s.type]}</span>${STEP_NAME[s.type]}</div>`).join('')}</div>
      <div class="row" style="justify-content:center"><button class="btn primary huge" id="start">${today ? 'עוד אימון' : 'התחל אימון'} ▶</button></div>
    </div>
    <h2>משחקים</h2>
    <div class="games">${games.map(([id, em, t, sub, s, max, cls]) => `<button class="gcard ${cls}" id="${id}">
      <span class="gem">${em}</span><b>${t}</b><small>${sub}</small>
      <span class="gbar"><i style="width:${Math.round(100 * s / max)}%"></i></span><small class="tnum">⭐ ${s} / ${max}</small></button>`).join('')}</div>
    <details class="journey"${today ? '' : ' open'}>
      <summary><h2>המסלול שלי בתיפוף</h2></summary>
      <p class="small muted">לחצו על שיעור שכבר עברתם (✓) כדי לתרגל אותו שוב, מתי שרוצים.</p>
      ${UNITS.map(u => {
        const list = SKILLS.filter(s => s.unit === u.id), b = BELTS[u.belt];
        return `<div class="unit"><h3><span class="belt" style="background:${b.color};color:${b.ink};padding:2px 10px"><i style="background:${b.color};width:18px;height:8px"></i></span>${esc(u.title)}</h3>
          <div class="nodes">${list.map(s => {
            const ss = store.skillState(p, s.id), i = SKILLS.indexOf(s), state = ss.mastered ? 'done' : i === p.skillIdx ? 'now' : 'locked';
            return `<button class="node ${state}" data-sk="${s.id}"><span class="dot">${ss.mastered ? '✓' : state === 'now' ? '▶' : '🔒'}</span><div class="grow"><div class="t">${esc(s.title)}</div><div class="s">${stickHTML(s.pattern)}</div></div>${ss.mastered ? '<span class="replay">🔁 לתרגל</span>' : ''}</button>`;
          }).join('')}</div></div>`;
      }).join('')}
    </details>
    <div class="row" style="justify-content:center"><button class="btn quiet" id="parents">👪 אזור הורים</button></div>
    <p class="center muted small tnum">גרסה ${APP_VERSION} · <button class="btn quiet" id="homeUpd" style="min-height:0;padding:0;font-size:inherit">בדיקת עדכון</button></p>`);
  say(line);
  $('#start').onclick = async () => { await audio.init(); runSession(p, home); };
  $('#beats').onclick = async () => { await audio.init(); beatsMenu(p, home); };
  // the journey: tap a lesson already passed to practise it again; the current one starts today's session
  $$('.node[data-sk]').forEach(b => b.onclick = async () => {
    const id = b.dataset.sk, ss = store.skillState(p, id);
    if (ss.mastered) { await audio.init(); runSession(p, home, id); }
    else if (b.classList.contains('now')) $('#start').click();
    else toast('השלב הזה ייפתח אחרי שתעבור את השלבים הקודמים 🔒');
  });
  $('#limbs').onclick = async () => { await audio.init(); limbsMenu(p, home); };
  $('#fills').onclick = async () => { await audio.init(); fillsMenu(p, home); };
  if ($('#feet')) $('#feet').onclick = async () => { await audio.init(); feetMenu(p, home); };
  $('#recorder').onclick = async () => { await audio.init(); recorderMenu(p, home); };
  $('#parents').onclick = () => parentGate();
  if ($('#openOk')) $('#openOk').onclick = () => { p.settings.openInfo = true; store.save(); $('#openInfo').hidden = true; };
  $('#homeUpd').onclick = async () => { const v = await newerVersion(); if (v) showUpdateBar(v); else toast(location.protocol === 'file:' ? 'בקובץ מהמחשב אין בדיקת עדכונים' : 'זו הגרסה העדכנית ✓'); };
  $('#who').onclick = () => { store.setActive(null); picker(); };
  const link = takeLink();
  if (link && link.G) {
    if (link.G.kitOnly && p.settings.surface !== 'kit') toast('את התרגיל הזה מנגנים על תופים חשמליים');
    else openItem(link.G, p, link.id, home);
  }
}

// ---------- parents ----------
function parentGate() {
  const first = !store.hasParentPass();
  render(`<div class="card col"><h2>אזור הורים</h2>
    <p>${first ? 'בחרו סיסמת הורים (לפחות 4 תווים). היא תישמר במכשיר הזה בלבד, כדאי לרשום אותה.' : 'הזינו את סיסמת ההורים:'}</p>
    <input class="field" id="pw" type="password" autocomplete="${first ? 'new-password' : 'current-password'}" aria-label="סיסמה">
    ${first ? '<input class="field" id="pw2" type="password" autocomplete="new-password" placeholder="שוב, לאימות" aria-label="אימות סיסמה">' : ''}
    <div class="row"><button class="btn primary" id="ok">${first ? 'שמירה וכניסה' : 'כניסה'}</button><button class="btn" id="back">חזרה</button></div><p class="muted small" id="msg"></p></div>`);
  $('#pw').focus();
  const msg = t => { $('#msg').textContent = t; };
  const go = async () => {
    const pw = $('#pw').value;
    if (first) {
      if (pw.length < 4) return msg('הסיסמה צריכה לפחות 4 תווים.');
      if (pw !== $('#pw2').value) return msg('הסיסמאות לא זהות.');
      await store.setParentPass(pw); toast('הסיסמה נשמרה'); return parents('overview');
    }
    if (await store.checkParentPass(pw)) parents('overview'); else { msg('סיסמה שגויה, נסו שוב.'); $('#pw').value = ''; $('#pw').focus(); }
  };
  $('#ok').onclick = go; $$('.field').forEach(f => f.onkeydown = e => { if (e.key === 'Enter') go(); });
  $('#back').onclick = home;
}

const WEAK_TXT = {
  miss: 'מדלג על מכות', extra: 'מכות מיותרות (המקל קופץ)', rush: 'נוטה למהר לפני הטיק', drag: 'נוטה לאחר אחרי הטיק', unsteady: 'קצב לא יציב',
  double: 'המכה השנייה בדאבל חלשה', leftWeak: 'יד שמאל חלשה מימין', rightWeak: 'יד ימין חלשה משמאל', accent: 'אקצנט לא בולט', uneven: 'עוצמה לא אחידה',
  wrongHand: 'ידיים מתחלפות (ימין/שמאל)', footLate: 'הרגל מאחרת אחרי היד', kit_hat: 'היי-האט לא מדויק', kit_snare: 'סנר לא מדויק', kit_kick: 'בס לא מדויק', footEarly: 'הרגל ממהרת לפני היד',
  kit_tom1: 'טום 1 לא מדויק', kit_tom2: 'טום 2 לא מדויק', kit_tom3: 'פלור לא מדויק', kit_crash: 'נחיתה על הקראש לא מדויקת',
  kit_ride: 'רייד לא מדויק', kit_pedal: 'רגל שמאל (פדל היי-האט) לא מדויקת',
};

// The drummer whose data the parents' area shows; switching here doesn't change who is drumming.
let viewId = null;

function parents(tab, id = viewId) {
  const kids = store.all(), p = kids.find(k => k.id === id) || store.active() || kids[0];
  viewId = p.id;
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="חזרה">→</button><h2 class="grow">אזור הורים · ${esc(p.name)}</h2></div>
    ${kids.length > 1 ? `<div class="ptabs" aria-label="מתופפים">${kids.map(k => `<button class="${k.id === p.id ? 'on' : ''}" data-kid="${k.id}" aria-pressed="${k.id === p.id}">${k.avatar} ${esc(k.name)}</button>`).join('')}</div>` : ''}
    <div class="ptabs" role="tablist">${[['overview', 'סקירה'], ['skills', 'מיומנויות'], ['history', 'היסטוריה'], ['settings', 'הגדרות'], ['about', 'איך זה עובד']].map(([k, t]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${k === tab}">${t}</button>`).join('')}</div>
    <div id="pbody" class="col"></div>`);
  $('#back').onclick = () => { viewId = null; route(); };
  $$('[data-kid]').forEach(b => b.onclick = () => parents(tab, b.dataset.kid));
  $$('[data-tab]').forEach(b => b.onclick = () => parents(b.dataset.tab));
  ({ overview, skills, history, settings, about }[tab])(p, $('#pbody'));
}

function familyHTML(cur) {
  const kids = store.all(); if (kids.length < 2) return '';
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return store.dayKey(d); });
  return `<div class="card scroll"><h3 style="margin-bottom:8px">כל המתופפים</h3><table class="tbl"><thead><tr><th>מתופף</th><th>חגורה</th><th>שלב</th><th>דקות השבוע</th><th>רצף</th><th>ציון ממוצע</th><th>אימון אחרון</th></tr></thead><tbody>
    ${kids.map(k => { const last = k.rounds.slice(-20), avg = last.length ? Math.round(last.reduce((a, r) => a + r.score, 0) / last.length) : '—', ls = k.sessions[k.sessions.length - 1];
      return `<tr data-kid="${k.id}" style="cursor:pointer${k.id === cur.id ? ';font-weight:700' : ''}"><td>${k.avatar} ${esc(k.name)}</td><td>${esc(BELTS[store.beltIndex(k)].name)}</td><td>${store.allDone(k) ? 'סיים' : esc(store.currentSkill(k).title)}</td><td class="tnum">${Math.round(week.reduce((a, d) => a + (k.days[d] || 0), 0) / 60)}</td><td class="tnum">${store.streakAlive(k)}</td><td class="tnum">${avg}</td><td>${ls ? new Date(ls.ts).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }) : '—'}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}

function overview(p, el) {
  const cur = store.allDone(p) ? null : store.currentSkill(p), st = cur && store.skillState(p, cur.id);
  const totalSec = Object.values(p.days).reduce((a, b) => a + b, 0);
  const last = p.rounds.slice(-20), avg = last.length ? Math.round(last.reduce((a, r) => a + r.score, 0) / last.length) : 0;
  const weak = Object.entries(p.weakTally).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
  el.innerHTML = `${familyHTML(p)}
    <div class="kpis">
      <div class="kpi"><span>שלב נוכחי</span><b style="font-size:20px">${cur ? esc(cur.title) : 'סיים את המסלול'}</b><span>${cur ? `מהירות ${st.bpm || startOf(p, cur)} מתוך ${targetOf(p, cur)}` : ''}</span></div>
      <div class="kpi"><span>חגורה</span><b style="font-size:20px">${esc(BELTS[store.beltIndex(p)].name)}</b><span>${SKILLS.filter(s => store.skillState(p, s.id).mastered).length} מתוך ${SKILLS.length} שלבים</span></div>
      <div class="kpi"><span>זמן תרגול כולל</span><b>${Math.round(totalSec / 60)} דק׳</b><span>${p.sessions.length} אימונים · רצף ${store.streakAlive(p)}</span></div>
      <div class="kpi"><span>ציון ממוצע (20 אחרונים)</span><b>${avg || '—'}</b><span>${p.rounds.length} סיבובים</span></div>
    </div>
    <div class="card col"><h3>ציון לכל סיבוב</h3><canvas class="chart" id="c1"></canvas><p class="muted small">קו מקווקו: ציון 80, הסף להעלאת מהירות. נקודות כתומות הן מבחנים.</p></div>
    <div class="card col"><h3>דקות תרגול ב-14 הימים האחרונים</h3><canvas class="chart" id="c2" style="height:150px"></canvas></div>
    <div class="card col"><h3>על מה כדאי לשים לב</h3>
      ${weak.length ? weak.map(([k]) => `<div class="setrow"><span class="lbl"><b>${WEAK_TXT[k]}</b><br><span class="muted small">${esc(TIPS[k].say)}</span></span></div>`).join('') : '<p class="muted">עוד אין מספיק נתונים. אחרי כמה אימונים יופיעו כאן הדפוסים שחוזרים.</p>'}
      <p class="muted small">המאמן מכניס תרגיל ממוקד לאימון כשחולשה חוזרת על עצמה.</p></div>`;
  el.querySelectorAll('[data-kid]').forEach(r => r.onclick = () => parents('overview', r.dataset.kid));
  scoreChart($('#c1'), p.rounds.slice(-50));
  daysChart($('#c2'), p);
}

function skills(p, el) {
  el.innerHTML = `<div class="card scroll"><table class="tbl"><thead><tr><th>שלב</th><th>מצב</th><th>מהירות</th><th>יעד</th><th>סיבובים</th><th>מבחנים</th></tr></thead><tbody>
    ${SKILLS.map((s, i) => { const ss = store.skillState(p, s.id), state = ss.mastered ? '<span class="pill ok">הושלם</span>' : i === p.skillIdx ? '<span class="pill now">עכשיו</span>' : '<span class="pill lock">נעול</span>';
      return `<tr><td><b>${esc(s.title)}</b><br><span class="muted small" style="direction:ltr;display:inline-block">${stickHTML(s.pattern)}</span></td><td>${state}</td><td class="tnum">${ss.bpm || (ss.mastered ? targetOf(p, s) : '—')}</td><td class="tnum">${targetOf(p, s)}</td><td class="tnum">${ss.rounds}</td><td class="tnum">${ss.tests.length ? ss.tests.map(t => t.pass ? '✓' : '✗').join(' ') : '—'}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">🎸 מקצבי רוק</h3><table class="tbl"><thead><tr><th>מקצב</th><th>כוכבים</th><th>מהירות</th><th>ציון הכי טוב</th><th>ניסיונות</th></tr></thead><tbody>
      ${BEATS.map(b => { const bs = beatState(p, b.id); return `<tr><td>${b.n}</td><td>${bs.plays ? '★'.repeat(bs.stars) || '—' : '—'}</td><td class="tnum">${bs.bpm || '—'}</td><td class="tnum">${bs.plays ? bs.best : '—'}</td><td class="tnum">${bs.plays}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">🦶 יד ורגל</h3><table class="tbl"><thead><tr><th>תרגיל</th><th>כוכבים</th><th>מהירות</th><th>ציון הכי טוב</th><th>ניסיונות</th></tr></thead><tbody>
      ${LIMBS.map(b => { const bs = limbState(p, b.id); return `<tr><td>${b.n}. ${esc(b.short)}</td><td>${bs.plays ? '★'.repeat(bs.stars) || '—' : '—'}</td><td class="tnum">${bs.bpm || '—'}</td><td class="tnum">${bs.plays ? bs.best : '—'}</td><td class="tnum">${bs.plays}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">🥁 פילים</h3><table class="tbl"><thead><tr><th>פיל</th><th>כוכבים</th><th>מהירות</th><th>ציון הכי טוב</th><th>ניסיונות</th></tr></thead><tbody>
      ${FILLS.map(b => { const bs = fillState(p, b.id); return `<tr><td>${b.n}. ${esc(b.short)}</td><td>${bs.plays ? '★'.repeat(bs.stars) || '—' : '—'}</td><td class="tnum">${bs.bpm || '—'}</td><td class="tnum">${bs.plays ? bs.best : '—'}</td><td class="tnum">${bs.plays}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">👟 רגליים</h3><table class="tbl"><thead><tr><th>תרגיל</th><th>כוכבים</th><th>מהירות</th><th>ציון הכי טוב</th><th>ניסיונות</th></tr></thead><tbody>
      ${FEET.map(b => { const bs = footState(p, b.id); return `<tr><td>${b.n}. ${esc(b.short)}</td><td>${bs.plays ? '★'.repeat(bs.stars) || '—' : '—'}</td><td class="tnum">${bs.bpm || '—'}</td><td class="tnum">${bs.plays ? bs.best : '—'}</td><td class="tnum">${bs.plays}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">🎵 חלילית</h3><table class="tbl"><thead><tr><th>שלב</th><th>כוכבים</th><th>ציון הכי טוב</th><th>ניסיונות</th></tr></thead><tbody>
      ${LEVELS.map(l => { const ls = levelState(p, l.id); return `<tr><td>${l.n}. ${esc(l.title)}</td><td>${ls.plays ? '★'.repeat(ls.stars) || '—' : '—'}</td><td class="tnum">${ls.plays ? ls.best : '—'}</td><td class="tnum">${ls.plays}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="card col"><h3>שינוי שלב ידני</h3><p class="muted small">המאמן מתקדם לבד לפי מבחנים. השתמשו בזה רק אם המורה כבר לימד שלב, או אם הילד צריך לחזור אחורה.</p>
      <div class="row"><button class="btn" id="prev">שלב אחורה</button><button class="btn" id="skip">דלג לשלב הבא</button>${store.allDone(p) ? '' : `<button class="btn" id="testNow">${store.skillState(p, store.currentSkill(p).id).testNext ? '✓ מבחן באימון הבא (ביטול)' : '🏅 דילוג למבחן'}</button>`}</div>
      <p class="muted small">"דילוג למבחן": באימון הבא הילד ניגש ישר למבחן של השלב הנוכחי במהירות היעד, בלי סיבובי תרגול. מי שלא עובר ממשיך לתרגל כרגיל.</p></div>`;
  if ($('#testNow')) $('#testNow').onclick = () => { const ss = store.skillState(p, store.currentSkill(p).id); ss.testNext = !ss.testNext; store.save(); toast(ss.testNext ? 'באימון הבא: מבחן' : 'בוטל'); parents('skills'); };
  $('#skip').onclick = async () => {
    if (store.allDone(p)) return;
    const s = store.currentSkill(p);
    if (!await confirmBox(`לסמן את "${s.title}" כהושלם ולעבור לשלב הבא?`, 'כן, לדלג')) return;
    const ss = store.skillState(p, s.id); ss.mastered = true; ss.masteredTs = Date.now(); ss.strength = 0.7; ss.lastTs = Date.now(); p.skillIdx++; store.save(); parents('skills');
  };
  $('#prev').onclick = async () => {
    if (p.skillIdx === 0) return;
    const s = SKILLS[p.skillIdx - 1];
    if (!await confirmBox(`לחזור לשלב "${s.title}"? הוא יסומן כלא הושלם.`, 'כן, לחזור')) return;
    p.skillIdx--; const ss = store.skillState(p, s.id); ss.mastered = false; ss.recent = []; store.save(); parents('skills');
  };
}

function history(p, el) {
  const ss = [...p.sessions].reverse().slice(0, 40);
  el.innerHTML = `<div class="card scroll"><table class="tbl"><thead><tr><th>תאריך</th><th>דקות</th><th>סיבובים</th><th>הכי טוב</th><th>נקודות</th><th>אירועים</th></tr></thead><tbody>
    ${ss.length ? ss.map(s => `<tr><td>${new Date(s.ts).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })} ${new Date(s.ts).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</td><td class="tnum">${Math.round(s.dur / 60)}</td><td class="tnum">${s.rounds}</td><td class="tnum">${s.best}</td><td class="tnum">${s.xp}</td><td>${(s.events || []).map(e => `${e.pass ? '🏅' : '✗'} ${esc(SKILL_BY_ID[e.skill]?.title || '')}`).join(', ')}${s.beats ? '🎸 מקצבי רוק' : ''}${s.limbs ? '🦶 יד ורגל' : ''}${s.fills ? '🥁 פילים' : ''}${s.feet ? '👟 רגל שמאל' : ''}${s.recorder ? '🎵 חלילית' : ''}${s.early ? ' (הופסק)' : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">עוד אין אימונים.</td></tr>'}
    </tbody></table></div>
    <div class="card scroll"><h3 style="margin-bottom:8px">סיבובים אחרונים</h3><table class="tbl"><thead><tr><th>שלב</th><th>סוג</th><th>מהירות</th><th>ציון</th><th>סטייה ממוצעת</th><th>הערות</th></tr></thead><tbody>
    ${[...p.rounds].reverse().slice(0, 40).map(r => `<tr><td>${esc((SKILL_BY_ID[r.skill] || BEAT_BY_ID[r.skill] || LIMB_BY_ID[r.skill] || FILL_BY_ID[r.skill] || FOOT_BY_ID[r.skill] || LEVEL_BY_ID[r.skill])?.title || r.skill)}</td><td>${{ lesson: 'שיעור', test: 'מבחן', review: 'חזרה', warmup: 'חימום', remedial: 'ממוקד', challenge: 'אתגר', practice: 'תרגול חופשי', beat: 'מקצב', limb: 'יד ורגל', fill: 'פיל', foot: 'רגליים', recorder: 'חלילית' }[r.kind] || ''}</td><td class="tnum">${r.bpm ?? ''}</td><td class="tnum"><b>${r.score}</b></td><td class="tnum" dir="ltr">${r.meanOff != null ? (r.meanOff > 0 ? '+' : '') + Math.round(r.meanOff * 1000) + 'ms' : ''}</td><td class="small">${(r.weak || []).map(w => WEAK_TXT[w]).join(' · ')}</td></tr>`).join('')}
    </tbody></table></div>`;
}

function settings(p, el) {
  const S = p.settings, c = p.calib;
  if (S.kitHands == null) S.kitHands = 'split';
  const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(S[key]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  el.innerHTML = `
    <div class="card">
      <div class="setrow"><span class="lbl"><b>אורך אימון</b><br><span class="muted small">המאמן מתאים כמה סיבובים יהיו</span></span>${seg('sessionMin', [[5, '5 דק׳'], [10, '10'], [15, '15'], [20, '20']])}</div>
      <div class="setrow" data-nomirror><span class="lbl"><b>מתופף ימני או שמאלי</b><br><span class="muted small">שמאלי: התופים מסודרים הפוך, וכל ההוראות במשחק מתהפכות (יד שמאל מובילה, בס ברגל שמאל, היי-האט ברגל ימין)</span></span>${seg('lefty', [['false', 'ימני'], ['true', 'שמאלי']])}</div>
      <div class="setrow"><span class="lbl"><b>משטח</b><br><span class="muted small">משנה מסנן, טיק-טק, יעדי מהירות (כרית: 10% לאט יותר)</span></span>${seg('surface', [['pad', 'פד'], ['pillow', 'כרית / ספר'], ['kit', 'תופים חשמליים']])}</div>
      ${S.surface === 'kit' ? `<div class="setrow col" style="align-items:stretch"><span class="lbl"><b>תופים חשמליים (MIDI)</b><br><span class="muted small">חברו את המודול בכבל USB, ולחצו "בדיקת תופים". הכו על כל תוף ובדקו שהשם נכון.</span></span>
        <div class="row" data-nomirror><b class="small">סידור התופים (לכל השחקנים):</b><div class="seg" id="kitSide">${KIT_OPTS.map(([v, , t]) => `<button data-ks="${v}" class="${store.kitSide() === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <div class="row"><b class="small">באימון התיפוף:</b>${seg('kitHands', [['split', 'יד אחת על טום, השנייה על סנר'], ['snare', 'הכל על הסנר']])}</div>
        <p class="muted small">"טום וסנר": כל יד על התוף שבצד שלה, ריתמו יודע איזו יד הכתה ובודק שהידיים לא מתחלפות. "הכל על הסנר": כמו על פד, בלי בדיקת ידיים.</p>
        <div class="row"><button class="btn" id="kitTest">🎛️ בדיקת תופים</button><span class="small" id="kitName"></span></div>
        <div class="kitlog" id="kitLog"></div></div>` : ''}
      <div class="setrow"><span class="lbl"><b>אוזניות</b><br><span class="muted small">עם אוזניות: צלילי עזרה בתחילת שלב, אין סינון טיק-טק</span></span>${seg('headphones', [[false, 'בלי'], [true, 'עם']])}</div>
      <div class="setrow"><span class="lbl"><b>עוצמת טיק-טק</b></span><input type="range" id="vol" min="0.2" max="1" step="0.05" value="${S.volume}" style="flex:1;min-width:150px"></div>
    </div>
    <div class="card col"><h3>גרסה</h3><div class="row"><span class="grow">האפליקציה בגרסה <b class="tnum">${APP_VERSION}</b></span><button class="btn" id="checkUpd">בדיקת עדכונים</button></div></div>
    <div class="card col"><h3>כיול</h3>
      ${['pad', 'pillow'].map(k => `<p class="small">${k === 'pad' ? 'פד' : 'כרית'}: ${c[k] && c[k].method === 'skipped' ? 'דילגו על הכיול (ערכים רגילים)' : c[k] ? `כויל ${new Date(c[k].ts).toLocaleDateString('he-IL')} · עיכוב ${Math.round(c[k].latency * 1000)}ms` : 'לא כויל'}</p>`).join('')}
      <p class="muted small">כיילו מחדש כשמחליפים מכשיר, מקום, אוזניות (במיוחד בלוטות׳) או כשהבדיקה נראית לא מדויקת.</p>
      ${S.surface === 'kit' ? '<p class="small">תופים חשמליים: אין צורך בכיול.</p>' : `<div><button class="btn" id="recal">כיול מחדש (${S.surface === 'pad' ? 'פד' : 'כרית'})</button></div>`}</div>
    <div class="card col"><h3>מתופפים</h3>
      <div class="row"><label for="rn" class="small">שם:</label><input id="rn" class="field" style="font-size:18px;max-width:220px;padding:8px 12px" value="${esc(p.name)}"><button class="btn" id="saveName">שמירה</button></div>
      <div class="row"><button class="btn" id="addKid">➕ הוספת מתופף</button><button class="btn" id="switch">החלפת מתופף</button></div></div>
    <div class="card col"><h3>סיסמת הורים</h3>
      <div class="row"><input id="np" class="field" type="password" autocomplete="new-password" placeholder="סיסמה חדשה" aria-label="סיסמה חדשה" style="font-size:18px;max-width:220px;padding:8px 12px"><button class="btn" id="savePass">החלפת סיסמה</button></div></div>
    <div class="card col"><h3>גיבוי</h3><p class="muted small">ההתקדמות נשמרת בדפדפן של המכשיר הזה. לגיבוי או להעברה למכשיר אחר:</p>
      <div class="row"><button class="btn" id="exp">ייצוא קובץ</button><label class="btn" for="imp">ייבוא קובץ</label><input type="file" id="imp" accept="application/json,.json" hidden></div></div>
    <div class="card col"><h3>איפוס</h3><div class="row"><button class="btn danger" id="reset">איפוס ההתקדמות של ${esc(p.name)}</button><button class="btn quiet" id="del">מחיקת המתופף</button></div></div>`;
  $$('[data-ks]').forEach(b => b.onclick = () => { store.setKitSide(b.dataset.ks); const a = store.active(); if (a) mirror(a); parents('settings'); });
  $$('.seg[data-key]').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => {
    let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
    S[sg.dataset.key] = v; store.save(); if (p.id === store.active()?.id) mirror(p); setVoice({ on: S.voice, rate: S.voiceRate }); audio.setProfile(S.surface); parents('settings');
  }));
  if ($('#voiceSel')) $('#voiceSel').onchange = e => chooseVoice(e.target.value);
  if ($('#voiceTest')) $('#voiceTest').onclick = async e => { const btn = e.currentTarget, log = $('#voiceLog'); btn.disabled = true; log.textContent = ''; await voiceTest(t => { log.textContent += (log.textContent ? '\n' : '') + t; }); btn.disabled = false; };
  $('#vol').oninput = e => { S.volume = +e.target.value; audio.setVolume(S.volume); store.save(); };
  $('#checkUpd').onclick = async () => { const v = await newerVersion(); if (v) showUpdateBar(v); else toast(location.protocol === 'file:' ? 'בקובץ מהמחשב אין בדיקת עדכונים' : 'זו הגרסה העדכנית ✓'); };
  if ($('#kitTest')) $('#kitTest').onclick = async () => {
    const r = await audio.startMidi();
    if (!r.ok) { $('#kitName').innerHTML = micErrorHTML(r.reason); return; }
    $('#kitName').textContent = '✓ מחובר: ' + r.names.join(', ');
    const log = $('#kitLog'); if (kitOff) kitOff();
    kitOff = audio.onMidi(({ note, vel, drum, pad }) => {
      if (!document.contains(log)) { kitOff(); kitOff = null; return; }
      log.insertAdjacentHTML('afterbegin', `<div><b>${DRUM_HE[pad] || DRUM_HE[drum]}</b> <span class="muted tnum">תו ${note} · עוצמה ${vel}</span></div>`);
      while (log.children.length > 6) log.lastChild.remove();
    });
  };
  if ($('#recal')) $('#recal').onclick = async () => { await audio.init(); await calibrationFlow(p, { fromParents: true }); parents('settings'); };
  $('#saveName').onclick = () => { const v = $('#rn').value.trim(); if (v) { p.name = v; store.save(); toast('נשמר'); } };
  $('#savePass').onclick = async () => { const v = $('#np').value; if (v.length < 4) return toast('לפחות 4 תווים'); await store.setParentPass(v); $('#np').value = ''; toast('הסיסמה הוחלפה'); };
  $('#addKid').onclick = () => { const back = store.active()?.id ?? p.id; viewId = null; store.setActive(null); onboarding(undefined, back); };
  $('#switch').onclick = () => { viewId = null; store.setActive(null); picker(); };
  $('#exp').onclick = () => { const blob = new Blob([store.exportAll()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ritmo-backup-${store.dayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $('#imp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { store.importAll(await f.text()); toast('הגיבוי נטען'); route(); } catch (err) { toast('הקובץ לא תקין'); } };
  $('#reset').onclick = async () => { if (await confirmBox(`לאפס את כל ההתקדמות של ${p.name}? הכיול וההגדרות יישמרו.`, 'לאפס')) { store.resetProgress(p); toast('אופס'); parents('overview'); } };
  $('#del').onclick = async () => { if (await confirmBox(`למחוק את ${p.name} לגמרי?`, 'למחוק')) { store.remove(p.id); viewId = null; route(); } };
}

function about(p, el) {
  el.innerHTML = `<div class="card col">
    <h3>מה המאמן בודק</h3>
    <p><b>דיוק בזמן:</b> כל מכה נמדדת מול הטיק. "מושלם" זה בערך עד 25–35 אלפיות שנייה, "יופי" עד 45–75, תלוי במהירות.</p>
    <p><b>יציבות:</b> כמה הסטיות מהטיק קבועות. ילד שתמיד מקדים קצת יציב יותר מילד שקופץ.</p>
    <p><b>עוצמה:</b> המכה השנייה בדאבל לעומת הראשונה, ימין מול שמאל, ואקצנט מול מכות רכות.</p>
    <h3>איך מתקדמים</h3>
    <p>ציון 80 ומעלה מעלה את המהירות ב-4. שני סיבובים מתחת ל-55 מורידים ב-4. בשני סיבובים טובים במהירות היעד מתקיים מבחן של 24 פעימות. מעבר במבחן פותח את השלב הבא. בכל אימון יש חזרה על שלב ישן (חזרה מרווחת), ותרגיל ממוקד כשחולשה חוזרת.</p>
    <h3>מה המיקרופון לא יכול לדעת</h3>
    <p>המיקרופון שומע מתי ובאיזו עוצמה הייתה מכה, אבל לא <b>באיזו יד</b>. הבדיקה מניחה שהילד מנגן את התבנית שעל המסך. מדי פעם המאמן מבקש מהילד להסתכל על הידיים, ושווה להציץ ולוודא את הסדר ימין-שמאל, במיוחד בפרדידל.</p>
    <h3>טיפים לבדיקה מדויקת</h3>
    <p>מקום שקט, המכשיר על השולחן במרחק של כמטר, ואם אפשר אוזניות חוטיות. אחרי החלפת מכשיר או אוזניות כדאי לכייל מחדש.</p>
    <p class="muted small">הצליל מעובד במכשיר בלבד ולא נשמר. ההתקדמות נשמרת בדפדפן הזה.</p></div>`;
}

// ---------- charts ----------
function setupCanvas(cv) { const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * devicePixelRatio; cv.height = h * devicePixelRatio; const g = cv.getContext('2d'); g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); return { g, w, h }; }
function scoreChart(cv, rounds) {
  const { g, w, h } = setupCanvas(cv), padL = 30, padB = 18, padT = 8;
  const y = v => padT + (1 - v / 100) * (h - padT - padB);
  g.font = '12px "Varela Round", sans-serif'; g.fillStyle = '#5C6A8A'; g.strokeStyle = '#C8D7EF'; g.lineWidth = 1;
  [0, 50, 100].forEach(v => { g.beginPath(); g.moveTo(padL, y(v)); g.lineTo(w - 6, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v, padL - 6, y(v) + 4); });
  g.setLineDash([5, 4]); g.strokeStyle = '#1FB57A'; g.beginPath(); g.moveTo(padL, y(80)); g.lineTo(w - 6, y(80)); g.stroke(); g.setLineDash([]);
  if (rounds.length < 2) { g.textAlign = 'center'; g.fillText('אחרי כמה סיבובים יופיע כאן גרף', w / 2, h / 2); return; }
  const x = i => padL + 8 + i * (w - padL - 22) / (rounds.length - 1);
  g.strokeStyle = '#2E66F5'; g.lineWidth = 2.5; g.beginPath(); rounds.forEach((r, i) => i ? g.lineTo(x(i), y(r.score)) : g.moveTo(x(i), y(r.score))); g.stroke();
  rounds.forEach((r, i) => { g.fillStyle = r.kind === 'test' ? '#FF7324' : '#2E66F5'; g.beginPath(); g.arc(x(i), y(r.score), r.kind === 'test' ? 5 : (i === rounds.length - 1 ? 4.5 : 2.5), 0, 7); g.fill(); });
}
function daysChart(cv, p) {
  const { g, w, h } = setupCanvas(cv), padB = 20, padT = 14;
  const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push({ d, v: (p.days[store.dayKey(d)] || 0) / 60 }); }
  const mx = Math.max(5, ...days.map(d => d.v)), bw = w / 14;
  g.font = '11px "Varela Round", sans-serif'; g.textAlign = 'center';
  days.forEach((d, i) => {
    const bh = (d.v / mx) * (h - padT - padB), xx = i * bw + bw * 0.18;
    g.fillStyle = d.v >= p.settings.sessionMin * 0.6 ? '#1FB57A' : d.v > 0 ? '#9FD9BF' : '#E1EAF7';
    g.fillRect(xx, h - padB - Math.max(2, bh), bw * 0.64, Math.max(2, bh));
    g.fillStyle = '#5C6A8A'; g.fillText(d.d.getDate(), xx + bw * 0.32, h - 5);
    if (d.v >= 1) g.fillText(Math.round(d.v), xx + bw * 0.32, h - padB - bh - 3);
  });
}
