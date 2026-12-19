// Recorder (חלילית): a level map of notes, echo games and songs. The app hears which note is played
// (pitch tracking), so it can wait for the right note, show how high or low it sounds, and catch
// over-blowing (the note jumps an octave up). Fingerings are for a soprano recorder (same in German and
// Baroque systems for every note used here). Note colours follow the classroom boomwhacker colours.
import { audio } from './audio.js';
import * as store from './store.js';
import { render, coachHTML, say, mood, $, $$, esc, confetti, keepAwake, starsHTML, stopSpeaking } from './ui.js';
import { micErrorHTML } from './calib.js';
import { PitchTracker, cents } from './pitch.js';

// holes: [thumb, 1, 2, 3 (left hand), 4, 5, 6, 7 (right hand)], 1 = covered. f = sounding pitch of a soprano recorder.
export const NOTES = {
  C4: { he: 'דו', l: 'C', f: 523.25, c: '#E53935', holes: [1, 1, 1, 1, 1, 1, 1, 1] },
  D4: { he: 'רה', l: 'D', f: 587.33, c: '#FB8C00', holes: [1, 1, 1, 1, 1, 1, 1, 0] },
  E4: { he: 'מי', l: 'E', f: 659.26, c: '#F9C80E', holes: [1, 1, 1, 1, 1, 1, 0, 0], dark: true },
  G4: { he: 'סול', l: 'G', f: 783.99, c: '#2EAD5B', holes: [1, 1, 1, 1, 0, 0, 0, 0] },
  A4: { he: 'לה', l: 'A', f: 880.0, c: '#8E44E0', holes: [1, 1, 1, 0, 0, 0, 0, 0] },
  B4: { he: 'סי', l: 'B', f: 987.77, c: '#EC407A', holes: [1, 1, 0, 0, 0, 0, 0, 0] },
  C5: { he: 'דו גבוה', s: 'דו׳', l: 'C', f: 1046.5, c: '#E53935', holes: [1, 0, 1, 0, 0, 0, 0, 0], hi: true },
  D5: { he: 'רה גבוה', s: 'רה׳', l: 'D', f: 1174.66, c: '#FB8C00', holes: [0, 0, 1, 0, 0, 0, 0, 0], hi: true },
};
const short = id => NOTES[id].s || NOTES[id].he;

// melodies: "note:beats", default 1 beat
const SONGS = {
  buns: 'B4 A4 G4:2 B4 A4 G4:2 G4:.5 G4:.5 G4:.5 G4:.5 A4:.5 A4:.5 A4:.5 A4:.5 B4 A4 G4:2',
  moon: 'G4 G4 G4 A4 B4:2 A4:2 G4 B4 A4 A4 G4:4',
  mary: 'B4 A4 G4 A4 B4 B4 B4:2 A4 A4 A4:2 B4 D5 D5:2 B4 A4 G4 A4 B4 B4 B4 B4 A4 A4 B4 A4 G4:4',
  joy: 'B4 B4 C5 D5 D5 C5 B4 A4 G4 G4 A4 B4 B4:1.5 A4:.5 A4:2 B4 B4 C5 D5 D5 C5 B4 A4 G4 G4 A4 B4 A4:1.5 G4:.5 G4:2',
  low: 'E4 D4 C4:2 E4 D4 C4:2 C4:.5 C4:.5 C4:.5 C4:.5 D4:.5 D4:.5 D4:.5 D4:.5 E4 D4 C4:2',
  bells: 'B4 B4 B4:2 B4 B4 B4:2 B4 D5 G4:1.5 A4:.5 B4:4 C5 C5 C5:1.5 C5:.5 C5 B4 B4 B4:.5 B4:.5 B4 A4 A4 B4 A4:2 D5:2',
};
const parse = m => m.split(' ').map(t => { const [n, d] = t.split(':'); return { n, d: d ? +d : 1 }; });

export const LEVELS = [
  { type: 'note', note: 'B4' }, { type: 'note', note: 'A4' }, { type: 'note', note: 'G4' },
  { type: 'echo', pool: ['B4', 'A4', 'G4'], title: 'הד: סי, לה, סול' },
  { type: 'song', song: 'buns', title: 'לחמניות חמות' },
  { type: 'song', song: 'moon', title: 'אור הירח' },
  { type: 'note', note: 'C5' }, { type: 'note', note: 'D5' },
  { type: 'echo', pool: ['G4', 'A4', 'B4', 'C5', 'D5'], title: 'הד: מסול עד רה גבוה' },
  { type: 'song', song: 'mary', title: 'למרי היה כבש' },
  { type: 'song', song: 'joy', title: 'שיר השמחה' },
  { type: 'note', note: 'E4' }, { type: 'note', note: 'D4' }, { type: 'note', note: 'C4' },
  { type: 'echo', pool: ['C4', 'D4', 'E4', 'G4'], title: 'הד: התווים הנמוכים' },
  { type: 'song', song: 'low', title: 'לחמניות חמות בנמוך' },
  { type: 'song', song: 'bells', title: 'פעמונים' },
  { type: 'echo', pool: ['C4', 'D4', 'E4', 'G4', 'A4', 'B4', 'C5', 'D5'], title: 'הד: כל התווים' },
].map((l, i) => ({ ...l, id: 'rec' + (i + 1), n: i + 1, title: l.title || `התו ${NOTES[l.note].he}` }));
export const LEVEL_BY_ID = Object.fromEntries(LEVELS.map(l => [l.id, l]));
const ICON = { note: '🎵', echo: '👂', song: '🎶' };

export function levelState(p, id) {
  p.recorder = p.recorder || {};
  if (!p.recorder[id]) p.recorder[id] = { stars: 0, best: 0, plays: 0, lastTs: 0 };
  return p.recorder[id];
}
export const recorderStars = p => LEVELS.reduce((a, l) => a + levelState(p, l.id).stars, 0);
const unlocked = (p, i) => i === 0 || levelState(p, LEVELS[i - 1].id).stars > 0;

// ---------- drawings ----------
export function fingeringSVG(id, cls = '') {
  const nt = NOTES[id], col = nt.c;
  const ys = [0, 74, 110, 146, 200, 236, 272, 306];
  const hole = (i, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" class="hole ${nt.holes[i] ? 'on' : ''}" style="${nt.holes[i] ? `fill:${col}` : ''}"/>`;
  return `<svg data-nomirror class="fing ${cls}" viewBox="-2 0 136 350" role="img" aria-label="אצבוע של ${nt.he}">
    <path d="M44 6 h32 l4 34 h-40 z" class="wood dark"/><rect x="40" y="38" width="40" height="300" rx="14" class="wood"/>
    <rect x="52" y="44" width="16" height="10" rx="3" fill="#7A5230"/>
    ${hole(0, 16, 74, 10)}<text x="16" y="98" class="ft">אגודל</text><text x="16" y="110" class="ft">מאחור</text>
    ${[1, 2, 3, 4, 5, 6, 7].map(i => hole(i, 60, ys[i], i > 5 ? 8 : 10)).join('')}
    <text x="114" y="114" class="ft">שמאל</text><text x="114" y="250" class="ft">ימין</text>
    <line x1="92" y1="70" x2="92" y2="152" class="brace"/><line x1="92" y1="196" x2="92" y2="312" class="brace"/>
  </svg>`;
}
const bubble = (id, extra = '', attrs = '') => `<span class="nb ${NOTES[id].dark ? 'dk' : ''} ${NOTES[id].hi ? 'hi' : ''} ${extra}" style="--nc:${NOTES[id].c}" ${attrs}><b>${short(id)}</b><small>${NOTES[id].l}</small></span>`;

// ---------- hearing notes ----------
const IDS = Object.keys(NOTES);
// nearest note to a frequency: {id, up (one octave too high = over-blowing), c (cents off)} or null
export function classify(f) {
  // a real note first (high C is also low C an octave up); only then an over-blown one
  for (const up of [0, 1]) {
    let best = null;
    for (const id of IDS) {
      const c = cents(f, NOTES[id].f * (up ? 2 : 1));
      if (Math.abs(c) < 50 && (!best || Math.abs(c) < Math.abs(best.c))) best = { id, up: !!up, c };
    }
    if (best) return best;
  }
  return null;
}

// Turns pitch frames into note events. A note counts once it has sounded steadily for a moment
// (quicker for the note we wait for); the same note counts again only after a gap (tonguing "טו").
class Ear {
  constructor(tracker) { this.t = tracker; this.reset(); this.level = 0; }
  reset() { this.cur = null; this.since = 0; this.emitted = false; this.gapSince = 0; this.muteUntil = 0; }
  mute(sec) { this.reset(); this.muteUntil = performance.now() + sec * 1000; }
  // returns { heard: {id, up, c} | null, f, event: key | null } where key = 'B4' or 'B4^' (over-blown) or '?'
  frame(target) {
    const now = performance.now(), r = this.t.read();
    if (now < this.muteUntil) return { heard: null, f: 0, event: null };
    let h = r.f && r.clarity > 0.86 ? classify(r.f) : null;
    let key = h ? h.id + (h.up ? '^' : '') : r.f && r.clarity > 0.86 ? '?' : null;
    if (key && this.emitted && r.rms < this.level * 0.35) key = null; // tonguing dip inside a held note
    if (key === null) { // short dropouts don't end a note
      if (!this.gapSince) this.gapSince = now;
      if (now - this.gapSince < 45 && this.cur !== null) key = this.cur;
    } else this.gapSince = 0;
    if (key !== this.cur) { this.cur = key; this.since = now; this.emitted = false; }
    let event = null;
    if (key && !this.emitted && now - this.since >= (key === target ? 110 : 230)) { this.emitted = true; event = key; this.level = r.rms; }
    if (this.emitted && key && key !== '?') this.level = 0.9 * this.level + 0.1 * r.rms;
    return { heard: h, f: r.f, event };
  }
}

// ---------- session plumbing ----------
let live = null; // { tracker, raf, stop() } while a level listens
function stopLive() { if (live) { cancelAnimationFrame(live.raf); live.tracker.stop(); live = null; document.body.dataset.awake = ''; keepAwake(false); } }

async function startEar(onFrame) {
  stopLive();
  await audio.init();
  const tracker = new PitchTracker(), r = await tracker.start();
  if (!r.ok) return r;
  if (window.__ritmo) window.__ritmo.pitch = tracker;
  const ear = new Ear(tracker);
  live = { tracker, raf: 0, paused: false };
  const L = live;
  const loop = () => { if (live !== L) return; if (!L.paused) onFrame(ear); L.raf = requestAnimationFrame(loop); };
  loop();
  // the mic button turns the microphone fully off and on again
  const btn = $('#micBtn');
  const show = () => { if (!btn) return; btn.textContent = L.paused ? '🎙️ להקשיב שוב' : '⏸ הפסק הקשבה'; btn.classList.toggle('off', L.paused);
    $('.rmeter')?.classList.toggle('off', L.paused);
    if (L.paused) { $('#heard').innerHTML = '🔇'; $('#heard').style.background = ''; $('#needle').style.opacity = 0; $('#hint').textContent = 'המיקרופון כבוי'; } };
  if (btn) btn.onclick = async () => {
    if (live !== L) return;
    if (!L.paused) { L.paused = true; tracker.stop(); audio.stopMic(); }
    else { btn.disabled = true; const r2 = await tracker.start(); btn.disabled = false; if (!r2.ok) { $('#hint').textContent = 'לא הצלחתי לפתוח את המיקרופון'; return; } ear.reset(); L.paused = false; showHeard(null, null, 0); }
    show();
  };
  show();
  document.body.dataset.awake = '1'; keepAwake(true);
  return { ok: true, ear };
}

// plays notes on the recorder synth; resolves when done. onNote(i) fires as each note starts.
function playNotes(list, bpm, onNote) {
  const beat = 60 / bpm, t0 = audio.now() + 0.15; let t = t0;
  const times = list.map(x => { const s = t; t += x.d * beat; return s; });
  list.forEach((x, i) => audio.flute(times[i], NOTES[x.n].f, x.d * beat * 0.9));
  const timers = times.map((s, i) => setTimeout(() => onNote && onNote(i), (s - audio.now()) * 1000));
  return { dur: t - audio.now(), done: new Promise(res => setTimeout(res, (t - audio.now()) * 1000 + 50)), cancel: () => { timers.forEach(clearTimeout); audio.stopAll(); } };
}

// ---------- map ----------
export function recorderMenu(p, onExit, log = { ts: Date.now(), rounds: 0, xp: 0, best: 0, seconds: 0 }) {
  stopLive();
  const nextI = LEVELS.findIndex((l, i) => unlocked(p, i) && levelState(p, l.id).stars === 0);
  const line = nextI === 0 && !levelState(p, LEVELS[0].id).plays ? 'בוא נלמד לנגן בחלילית! מתחילים מהתו סי.' :
    nextI >= 0 ? `השלב הבא: ${LEVELS[nextI].title}` : 'סיימת את כל השלבים! נסה להגיע לשלושה כוכבים בכולם.';
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="חזרה">→</button><h2 class="grow">🎵 חלילית</h2><span class="chip">⭐ ${recorderStars(p)} / ${LEVELS.length * 3}</span></div>
    ${coachHTML(line)}
    <details data-nomirror class="card col rtips"><summary><b>🎵 איך מחזיקים ומנגנים</b></summary>
      <div class="rtipgrid">${fingeringSVG('G4', 'small')}<ul class="small">
        <li><b>יד שמאל למעלה</b>, יד ימין למטה. האגודל של שמאל סוגר את החור מאחור.</li>
        <li>סוגרים חורים עם <b>הכריות של האצבעות</b>, עד הסוף, בלי רווחים.</li>
        <li>נושפים <b>בעדינות</b>, כמו לקרר מרק. נשיפה חזקה מקפיצה את הצליל למעלה (צפצוף).</li>
        <li>מתחילים כל תו עם הלשון: <b>"טו"</b>. ככה שומעים כל תו לחוד.</li>
        <li>המיקרופון שומע איזה תו ניגנת, אז כדאי לנגן במקום שקט.</li>
      </ul></div></details>
    <div class="rmap">${LEVELS.map((l, i) => { const st = levelState(p, l.id), open = unlocked(p, i);
      const col = l.type === 'note' ? NOTES[l.note].c : l.type === 'echo' ? '#2E66F5' : '#FF7324';
      return `<button class="rnode ${open ? '' : 'locked'} ${i === nextI ? 'now' : ''} ${i % 4 === 1 ? 'r1' : i % 4 === 3 ? 'r3' : ''}" data-lv="${l.id}" ${open ? '' : 'disabled'} style="--lc:${col}">
        <span class="disc">${open ? (l.type === 'note' ? `<b>${short(l.note)}</b>` : ICON[l.type]) : '🔒'}</span>
        <span class="lt">${esc(l.title)}</span>${st.plays ? starsHTML(st.stars) : ''}</button>`; }).join('')}</div>`);
  say(line);
  $('#back').onclick = () => { if (log.rounds) store.finishSession(p, { ts: log.ts, dur: Math.round(log.seconds), rounds: log.rounds, xp: log.xp, best: log.best, events: [], recorder: true }); onExit(); };
  $$('[data-lv]').forEach(b => b.onclick = () => levelScreen(p, LEVEL_BY_ID[b.dataset.lv], onExit, log));
  const now = $('.rnode.now'); if (now) now.scrollIntoView({ block: 'center' });
}

function header(p, lv) {
  return `<div class="row"><button class="iconbtn" id="back" aria-label="למפה">→</button><h2 class="grow">${ICON[lv.type]} ${esc(lv.title)}</h2>${starsHTML(levelState(p, lv.id).stars)}</div>`;
}

async function levelScreen(p, lv, onExit, log) {
  stopLive(); stopSpeaking();
  const t0 = Date.now();
  const finish = (stars, score, extra) => {
    stopLive();
    const st = levelState(p, lv.id), first = st.stars === 0, secs = (Date.now() - t0) / 1000;
    st.plays++; st.lastTs = Date.now(); st.best = Math.max(st.best, score); st.stars = Math.max(st.stars, stars);
    const xp = stars * 5 + Math.round(score / 20); p.xp += xp;
    log.rounds++; log.xp += xp; log.best = Math.max(log.best, score); log.seconds += secs;
    store.addPracticeTime(p, secs);
    store.addRound(p, { ts: Date.now(), skill: lv.id, score, weak: [], kind: 'recorder' });
    store.save();
    audio.sfx(stars === 3 ? 'big' : 'win'); if (stars >= 2) confetti(stars === 3 ? 90 : 40);
    const next = LEVELS[lv.n];
    const line = stars === 3 ? 'מושלם! איזה מוזיקאי!' : stars === 2 ? 'יפה מאוד!' : 'עברת את השלב! אפשר לנסות שוב בשביל עוד כוכבים.';
    render(`${header(p, lv)}${coachHTML(line)}
      <div class="card col center rdone"><div class="bigstars">${starsHTML(stars)}</div>
        <p class="tnum">${extra}</p><span class="chip">+${xp} נק׳</span>
        ${first && next ? `<p><b>נפתח שלב חדש:</b> ${esc(next.title)} 🎉</p>` : ''}</div>
      <div class="row" style="justify-content:center"><button class="btn" id="again">🔁 שוב</button>${next ? '<button class="btn primary" id="next">לשלב הבא ←</button>' : ''}</div>`);
    say(line, { mood: 'cheer' }).then(() => mood(null));
    $('#back').onclick = () => recorderMenu(p, onExit, log);
    $('#again').onclick = () => levelScreen(p, lv, onExit, log);
    if (next) $('#next').onclick = () => levelScreen(p, next, onExit, log);
  };
  const ctx = { p, lv, onExit, log, finish };
  if (lv.type === 'note') return noteLevel(ctx);
  if (lv.type === 'echo') return echoLevel(ctx);
  return songLevel(ctx);
}

function micFail(ctx, r) {
  render(`${header(ctx.p, ctx.lv)}${coachHTML('')}<div class="card col">${micErrorHTML(r.reason)}<div class="row"><button class="btn" id="back2">חזרה</button></div></div>`);
  say('אני צריך את המיקרופון כדי לשמוע אותך. בקש עזרה מאבא או אמא.');
  const back = () => recorderMenu(ctx.p, ctx.onExit, ctx.log);
  $('#back').onclick = back; $('#back2').onclick = back;
}

// The live "what I hear" strip: the note heard and a needle for how high or low it is.
const meterHTML = () => `<div class="rmeter"><span class="heard" id="heard">🎧</span>
  <div class="gauge"><i class="zone"></i><i class="needle" id="needle"></i><span class="lo">נמוך</span><span class="hi">גבוה</span></div>
  <span class="hint" id="hint">נגן כשאתה מוכן</span><button class="btn micbtn" id="micBtn">⏸ הפסק הקשבה</button></div>`;
function showHeard(h, target, f) {
  const el = $('#heard'), nd = $('#needle'), hint = $('#hint'); if (!el) return;
  if (!f) { el.innerHTML = '🎧'; el.style.background = ''; nd.style.opacity = 0; hint.textContent = 'נגן כשאתה מוכן'; return; }
  if (!h) { el.innerHTML = '?'; el.style.background = '#9AA7C4'; nd.style.opacity = 0; hint.textContent = 'לא בדיוק תו. סגור את החורים עד הסוף'; return; }
  el.innerHTML = short(h.id); el.style.background = NOTES[h.id].c;
  const c = h.c; // the needle shows how far the heard note is from its exact pitch
  nd.style.opacity = 1; nd.style.left = `${50 + Math.max(-50, Math.min(50, c))}%`;
  nd.classList.toggle('ok', Math.abs(c) < 20);
  hint.textContent = h.up ? 'נשוף חלש יותר 🌬️' : h.id !== target && target ? `זה ${NOTES[h.id].he}. צריך ${NOTES[target].he}` : Math.abs(c) < 20 ? 'בדיוק! 🎯' : c > 0 ? 'קצת גבוה: נשוף חלש יותר' : 'קצת נמוך: נשוף קצת יותר חזק';
}

// ---------- note level: learn one note, hold it three times ----------
async function noteLevel(ctx) {
  const { p, lv } = ctx, id = lv.note, nt = NOTES[id], HOLD = 1.0, NEED = 3;
  const C = 2 * Math.PI * 70;
  render(`${header(p, lv)}
    ${coachHTML(`זה התו ${nt.he}. סגור את החורים הצבועים ונשוף בעדינות: "טוווו".`)}
    <div class="card rnote">
      ${fingeringSVG(id)}
      <div class="col" style="align-items:center;gap:14px">
        <div class="holdwrap"><svg class="hold" viewBox="0 0 160 160"><circle cx="80" cy="80" r="70" class="bg"/><circle cx="80" cy="80" r="70" class="fg" id="holdRing" stroke="${nt.c}" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 80 80)"/></svg>
        <div class="holdnote">${bubble(id, 'xl')}</div></div>
        <div class="dots" id="dots">${Array.from({ length: NEED }, () => '<i></i>').join('')}</div>
        <button class="btn" id="hear">🔊 איך זה נשמע</button>
      </div>
    </div>
    ${meterHTML()}
    <p class="center muted small">החזק את התו שנייה אחת, ${NEED} פעמים.</p>`);
  say(`זה התו ${nt.he}. סגור את החורים הצבועים ונשוף בעדינות.`);
  $('#back').onclick = () => { stopLive(); recorderMenu(p, ctx.onExit, ctx.log); };
  let ear = null, got = 0, holdFrom = 0, lastOk = 0, done = false;
  const t0 = performance.now();
  $('#hear').onclick = async () => { await audio.init(); if (ear) ear.mute(1.4); audio.flute(audio.now() + 0.05, nt.f, 1.1); };
  const r = await startEar(e => {
    ear = e; if (done) return;
    const fr = e.frame(id), now = performance.now();
    showHeard(fr.heard, id, fr.f);
    const ok = fr.heard && fr.heard.id === id && !fr.heard.up;
    if (ok) { if (!holdFrom) holdFrom = now; lastOk = now; }
    else if (holdFrom && now - lastOk > 120) holdFrom = 0;
    const prog = holdFrom ? Math.min(1, (now - holdFrom) / 1000 / HOLD) : 0;
    const ring = $('#holdRing'); if (ring) ring.style.strokeDashoffset = C * (1 - prog);
    if (prog >= 1) {
      got++; holdFrom = 0; audio.sfx('pop');
      $$('#dots i').forEach((d, i) => d.classList.toggle('on', i < got));
      $('.holdnote .nb')?.classList.add('pop'); setTimeout(() => $('.holdnote .nb')?.classList.remove('pop'), 400);
      e.mute(0.5); // let go of the note before the next one counts
      if (got >= NEED) {
        done = true; const secs = (now - t0) / 1000, stars = secs <= 25 ? 3 : secs <= 60 ? 2 : 1;
        setTimeout(() => ctx.finish(stars, Math.max(40, Math.round(100 - Math.max(0, secs - 12) * 1.2)), `החזקת את ${nt.he} ${NEED} פעמים ב-${Math.round(secs)} שניות`), 400);
      }
    }
  });
  if (!r.ok) micFail(ctx, r);
}

// ---------- wait-mode track, shared by echo and songs ----------
// Shows the notes as coloured bubbles; each one waits until it's played. Wrong notes shake and count as slips.
function trackHTML(list, hidden = false) {
  return `<div class="rtrack" id="track" dir="ltr">${list.map((x, i) => bubble(x.n, `${x.d >= 2 ? 'long' : x.d < 1 ? 'shortn' : ''} ${hidden ? 'hid' : ''}`, `data-i="${i}"`)).join('')}</div>`;
}
function markCur(i) {
  $$('#track .nb').forEach(b => { const k = +b.dataset.i; b.classList.toggle('cur', k === i); b.classList.toggle('done', k < i); });
  const c = $(`#track .nb[data-i="${i}"]`); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
}
function shake(i) { const b = $(`#track .nb[data-i="${i}"]`); if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }

// ---------- echo level: listen to a short tune, play it back ----------
async function echoLevel(ctx) {
  const { p, lv } = ctx, PHRASES = 4;
  const phrase = len => { const out = []; while (out.length < len) { const n = lv.pool[Math.floor(Math.random() * lv.pool.length)]; if (!out.length || n !== out[out.length - 1].n) out.push({ n, d: 1 }); } return out; };
  const phrases = Array.from({ length: PHRASES }, (_, k) => phrase(k < 2 ? 3 : 4));
  let k = 0, i = 0, slips = 0, miss = 0, listening = false, ear = null, demo = null, done = false;
  const total = phrases.reduce((a, x) => a + x.length, 0);
  render(`${header(p, lv)}
    ${coachHTML('הקשב למנגינה, ואז נגן אותה בחזרה.')}
    <div class="row" style="justify-content:center"><span class="chip tnum" id="pcount"></span></div>
    <div class="card col rstage"><div id="trackWrap"></div>
      <div class="rfing" id="fing"></div></div>
    ${meterHTML()}
    <div class="row" style="justify-content:center"><button class="btn" id="replay">🔁 שוב</button><button class="btn" id="restart">⏮ מההתחלה</button></div>`);
  $('#restart').onclick = () => { done = true; demo && demo.cancel(); stopLive(); levelScreen(p, lv, ctx.onExit, ctx.log); };
  $('#back').onclick = () => { demo && demo.cancel(); stopLive(); recorderMenu(p, ctx.onExit, ctx.log); };
  const showFing = () => { const cur = phrases[k][i]; $('#fing').innerHTML = cur ? `${fingeringSVG(cur.n, 'small')}` : ''; };
  const playPhrase = async () => {
    listening = false; $('#replay').disabled = true;
    $('#trackWrap').innerHTML = trackHTML(phrases[k]); $('#pcount').textContent = `👂 מנגינה ${k + 1} מתוך ${PHRASES}`;
    $('#fing').innerHTML = '';
    say('הקשב...');
    demo = playNotes(phrases[k], 80, j => markCur(j));
    if (ear) ear.mute(demo.dur + 0.35);
    await demo.done; demo = null;
    await new Promise(res => setTimeout(res, 350)); // the speaker's last note fades out
    i = 0; markCur(0); showFing(); listening = true; $('#replay').disabled = false;
    say('עכשיו אתה! 🎵');
  };
  $('#replay').onclick = () => playPhrase();
  const r = await startEar(e => {
    ear = e; if (done) return;
    const target = listening ? phrases[k][i].n : null;
    const fr = e.frame(target);
    showHeard(fr.heard, target, fr.f);
    if (!listening || !fr.event || fr.event === '?') return;
    if (fr.event === target) {
      i++; miss = 0; audio.sfx('pop');
      if (i >= phrases[k].length) {
        markCur(i); listening = false; k++;
        if (k >= PHRASES) {
          done = true; const stars = slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
          return setTimeout(() => ctx.finish(stars, Math.round(100 * total / (total + slips)), `${PHRASES} מנגינות, ${slips} טעויות`), 500);
        }
        say('יופי! עוד אחת.', { mood: 'cheer' });
        setTimeout(() => { mood(null); playPhrase(); }, 900);
      } else { markCur(i); showFing(); }
    } else {
      slips++; miss++; shake(i);
      if (fr.event.endsWith('^')) say('נשוף חלש יותר 🌬️');
      else if (miss >= 2 && i > 0) { miss = 0; i = 0; markCur(0); showFing(); e.mute(0.4); say('בוא ננסה את המנגינה מההתחלה 🔁'); }
    }
  });
  if (!r.ok) return micFail(ctx, r);
  playPhrase();
}

// ---------- song level: play a whole tune note by note ----------
async function songLevel(ctx) {
  const { p, lv } = ctx, list = parse(SONGS[lv.song]);
  let i = 0, slips = 0, miss = 0, ear = null, demo = null, done = false, playing = false;
  let t0 = performance.now();
  render(`${header(p, lv)}
    ${coachHTML('כל תו מחכה לך. נגן אותו, ואז ממשיכים לבא.')}
    <div class="card col rstage">${trackHTML(list)}
      <div class="rfing" id="fing"></div></div>
    ${meterHTML()}
    <div class="row" style="justify-content:center"><button class="btn" id="demo">🔊 שמע את השיר</button><button class="btn" id="hideF">🙈 בלי אצבועים</button><button class="btn" id="restart">⏮ מההתחלה</button></div>`);
  say(`${lv.title}! כל תו מחכה לך. אפשר קודם לשמוע את השיר.`);
  let showF = true;
  const showFing = () => { $('#fing').innerHTML = showF && list[i] ? fingeringSVG(list[i].n, 'small') : ''; };
  markCur(0); showFing();
  $('#back').onclick = () => { demo && demo.cancel(); stopLive(); recorderMenu(p, ctx.onExit, ctx.log); };
  $('#restart').onclick = () => {
    if (playing) $('#demo').click();
    i = 0; slips = 0; miss = 0; t0 = performance.now(); markCur(0); showFing(); if (ear) ear.mute(0.3);
    say('מתחילים מההתחלה! 🎶');
  };
  $('#hideF').onclick = () => { showF = !showF; $('#hideF').textContent = showF ? '🙈 בלי אצבועים' : '👀 עם אצבועים'; showFing(); };
  $('#demo').onclick = async () => {
    if (playing) { demo && demo.cancel(); demo = null; playing = false; $('#demo').textContent = '🔊 שמע את השיר'; markCur(i); if (ear) ear.mute(0.3); return; }
    await audio.init(); playing = true; $('#demo').textContent = '⏹ עצור';
    demo = playNotes(list, 96, j => markCur(j));
    if (ear) ear.mute(demo.dur + 0.35);
    await demo.done; if (!playing) return;
    playing = false; demo = null; $('#demo').textContent = '🔊 שמע את השיר'; markCur(i);
  };
  const r = await startEar(e => {
    ear = e; if (done) return;
    const target = playing ? null : list[i].n;
    const fr = e.frame(target);
    showHeard(fr.heard, target, fr.f);
    if (playing || !fr.event || fr.event === '?') return;
    if (fr.event === target) {
      i++; miss = 0;
      if (i >= list.length) {
        done = true; markCur(i);
        const rate = slips / list.length, stars = rate <= 0.05 ? 3 : rate <= 0.2 ? 2 : 1, secs = (performance.now() - t0) / 1000;
        return setTimeout(() => ctx.finish(stars, Math.round(100 * list.length / (list.length + slips)), `${list.length} תווים, ${slips} טעויות, ${Math.round(secs)} שניות`), 500);
      }
      markCur(i); showFing();
    } else {
      // two wrong notes in a row: go back two notes and play into this one again
      slips++; miss++; shake(i);
      if (fr.event.endsWith('^')) say('נשוף חלש יותר 🌬️');
      else if (miss >= 2 && i > 0) {
        miss = 0; i = Math.max(0, i - 2); e.mute(0.4);
        setTimeout(() => { markCur(i); showFing(); $('#track')?.classList.add('rewind'); setTimeout(() => $('#track')?.classList.remove('rewind'), 500); }, 350);
        say('בוא ננגן שוב מקצת לפני 🔁');
      }
    }
  });
  if (!r.ok) micFail(ctx, r);
}
