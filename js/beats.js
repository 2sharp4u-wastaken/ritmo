// Groove games next to the coach's path: one-bar patterns in 8th notes, shown as a drum grid.
// The engine here runs any such game (rock beats below, hand-and-foot in limbs.js).
// One microphone can't tell the drums apart, so a take is graded as one stream of strokes
// (every 8th where any drum plays); what that stream should sound like is up to each game.
import { audio } from './audio.js';
import { Grader, TIPS } from './grader.js';
import { speedUp, SPEEDUP_SCORE } from './coach.js';
import * as store from './store.js';
import { render, coachHTML, say, mood, $, $$, esc, confetti, keepAwake, starsHTML, stopSpeaking } from './ui.js';
import { calibrationFlow, ensureMic, applyCalib, micErrorHTML } from './calib.js';

const STEP = 4, BARS = 4, COUNT_IN = 4;
const COUNTS = ['1', '+', '2', '+', '3', '+', '4', '+'];
const ALL = [0, 1, 2, 3, 4, 5, 6, 7];

// ---------- rock beats ----------
// Bass-drum 8th-note slots per beat (0 = "1", 1 = "and", ... 7 = "4 and"). Cymbal on every 8th, snare on 2 and 4.
const BASS = [[0, 2, 4, 6], [0, 4], [0, 4, 5], [0, 1, 4], [0, 1, 4, 5], [0, 3, 4], [0, 4, 7], [0, 3, 4, 7], [0, 3, 4, 5], [0, 3, 4, 5, 7],
  [0, 1, 3, 4], [0, 1, 3, 4, 7], [0, 1, 3, 4, 5], [0, 1, 3, 4, 5, 7], [0, 3, 7], [0, 3, 5], [0, 5, 7], [0, 3, 5, 7], [0, 1, 5, 7], [0, 1, 3, 5, 7]];
const SNARE = [2, 6];
export const BEATS = BASS.map((bass, i) => ({ id: 'rock' + (i + 1), n: i + 1, title: `מקצב רוק ${i + 1}`, bass,
  rows: [{ cls: 'hat', name: 'מצילה', on: ALL }, { cls: 'snare', name: 'סנר', on: SNARE }, { cls: 'kick', name: 'בס', on: bass }] }));
export const BEAT_BY_ID = Object.fromEntries(BEATS.map(b => [b.id, b]));

export const ROCK = {
  key: 'beats', kind: 'beat', items: BEATS, title: '🎸 מקצבי רוק', word: 'מקצב', backLabel: 'כל המקצבים',
  START: 60, TARGET: 96, FLOOR: 48, counts: COUNTS,
  intro: 'יד ימין על המצילה בכל שמינית, יד שמאל על הסנר ב-2 וב-4, ורגל על הבס. אני שומע את הזמן של כל מכה, ומצפה שהסנר והבס יישמעו חזק יותר.',
  menuLine: (rec, played) => rec ? (played ? `ממשיכים עם מקצב ${rec.n}?` : `בוא ננגן מקצבי רוק! מתחילים ממקצב ${rec.n}.`) : 'כל המקצבים עם כוכבים! נסה להגיע לשלושה כוכבים בכולם.',
  hint: 'ספירה: 1 ו 2 ו 3 ו 4 ו. ✕ = מצילה, ● = סנר ובס.',
  firstSay: 'קודם תקשיב איך המקצב נשמע, ואז תנגן איתי.',
  praise3: 'וואו! מתופף רוק אמיתי!',
  tips: {
    extra: 'שמעתי מכות כפולות. כשמכים ביחד במצילה ובסנר או בבס, שינחתו בדיוק באותו רגע.',
    accent: 'הסנר והבס צריכים להישמע חזק יותר מהמצילה לבד. תן לסנר מכה חזקה ב-2 וב-4!',
    kit_hat: 'ההיי-האט פחות מדויק משאר התופים. נגן רק אותו כמה פעמים, יציב ושווה, ואז תוסיף את השאר.',
    kit_snare: 'הסנר לא נופל בדיוק. ספור בקול ותכה בסנר בדיוק על "2" ועל "4".',
    kit_kick: 'הבס פחות מדויק. נגן לאט, ובדוק שהרגל נוחתת בדיוק יחד עם ההיי-האט.',
  },
  // every 8th is played; slots with snare or bass should sound louder
  cyc: item => ALL.map(k => ({ col: k, hand: 'R', acc: SNARE.includes(k) || item.bass.includes(k) })),
};

export function gameState(G, p, id) {
  p[G.key] = p[G.key] || {};
  if (!p[G.key][id]) p[G.key][id] = { bpm: null, best: 0, stars: 0, plays: 0, lastTs: 0 };
  return p[G.key][id];
}
export const beatState = (p, id) => gameState(ROCK, p, id);
export const gameStars = (G, p) => G.items.reduce((a, b) => a + gameState(G, p, b.id).stars, 0);
const nextItem = (G, p) => G.items.find(b => gameState(G, p, b.id).stars < 2) || null;

function gridHTML(G, item, mini = false) {
  const cells = (cls, on) => COUNTS.map((_, k) => `<i class="${cls} ${on.includes(k) ? 'x' : ''}" data-col="${k}"></i>`).join('');
  return `<div class="bgrid${mini ? ' mini' : ''}" dir="ltr">
    ${mini ? '' : `<span></span>${G.counts.map((c, k) => `<b data-col="${k}">${c}</b>`).join('')}`}
    ${item.rows.map(r => `${mini ? '' : `<span>${r.name}</span>`}${cells(r.cls, r.on)}`).join('')}
    ${mini ? '' : `<span></span>${COUNTS.map((_, k) => `<i class="res" data-res="${k}"></i>`).join('')}`}
  </div>`;
}

// ---------- menu ----------
export function gameMenu(G, p, onExit, log = { ts: Date.now(), rounds: 0, xp: 0, best: 0, seconds: 0 }) {
  const rec = nextItem(G, p), total = gameStars(G, p);
  const line = G.menuLine(rec, rec && gameState(G, p, rec.id).plays);
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="חזרה">→</button><h2 class="grow">${G.title}</h2><span class="chip">⭐ ${total} / ${G.items.length * 3}</span></div>
    ${coachHTML(line)}
    <p class="muted small">${G.intro}</p>
    ${G.introHTML || ''}
    <div class="beatlist">${G.items.map(b => { const st = gameState(G, p, b.id);
      return `<button class="beatcard ${rec && rec.id === b.id ? 'now' : ''}" data-beat="${b.id}"><span class="num">${b.n}</span>${b.short ? `<small class="bname">${esc(b.short)}</small>` : ''}${gridHTML(G, b, true)}
        <span class="meta">${starsHTML(st.stars)}<small>${st.plays ? `🥁 ${st.bpm || startOf(G, p, b)}` : 'חדש'}</small></span></button>`; }).join('')}</div>`);
  say(line);
  $('#back').onclick = () => { finishLog(G, p, log); onExit(); };
  $$('[data-beat]').forEach(b => b.onclick = () => itemScreen(G, p, G.items.find(x => x.id === b.dataset.beat), onExit, log, null, { listen: true }));
}
export const beatsMenu = (p, onExit, log) => gameMenu(ROCK, p, onExit, log);

function finishLog(G, p, log) {
  if (log.rounds) store.finishSession(p, { ts: log.ts, dur: Math.round(log.seconds), rounds: log.rounds, xp: log.xp, best: log.best, events: [], [G.key]: true });
}

// ---------- one pattern ----------
// Opening a pattern starts listening right away; the arrows flip to the neighbouring pattern without stopping the sound.
function itemScreen(G, p, item, onExit, log, result = null, { listen = false } = {}) {
  const st = gameState(G, p, item.id), idx = G.items.indexOf(item);
  const prev = G.items[idx - 1], next = G.items[idx + 1];
  let bpm = st.bpm || startOf(G, p, item);
  const r = result;
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="${G.backLabel}">→</button><h2 class="grow">${G.word} ${item.n}</h2>${starsHTML(st.stars)}</div>
    ${coachHTML('')}
    <div class="stagecard">
      <div class="hwinfo"><span>${esc(item.title)}</span><span class="tnum">${st.best ? `הכי טוב: ${st.best}` : ''}</span></div>
      <div class="bstage">${gridHTML(G, item)}<div class="bcount" id="bcount"></div></div>
      ${G.sayCount ? '<div class="saycount" id="saycount" aria-hidden="true"></div>' : ''}
      <p class="lookhint">${item.how ? esc(item.how) + ' ' : ''}${G.hint}</p>
    </div>
    <div class="row itemnav"><button class="btn" id="prevItem" ${prev ? '' : 'disabled'}>→ ${prev ? `${G.word} ${prev.n}` : ''}</button><span class="muted small tnum">${item.n} / ${G.items.length}</span><button class="btn" id="nextItem" ${next ? '' : 'disabled'}>${next ? `${G.word} ${next.n}` : ''} ←</button></div>
    ${r ? resultHTML(r) : ''}
    <div class="col" id="ctl" style="align-items:center">
      <div class="row" style="justify-content:center"><button class="btn" id="slower" aria-label="לאט יותר">🐢 −</button><span class="chip tnum" id="bpmLbl">🥁 ${bpm}</span><button class="btn" id="faster" aria-label="מהר יותר">+ 🐇</button></div>
      <div class="row" style="justify-content:center"><button class="btn" id="listen"></button><button class="btn primary huge" id="play">${r ? 'עוד פעם' : 'לנגן!'}</button></div>
    </div>`);
  if (r) requestAnimationFrame(() => { const f = $('#ringFg'); if (f) f.style.strokeDashoffset = 2 * Math.PI * 52 * (1 - r.m.score / 100); });
  const listenBtn = () => { const b = $('#listen'); if (!b) return; b.textContent = loop ? '⏹ עצור' : '🔊 להקשיב'; };
  const setBpm = v => { bpm = Math.max(G.FLOOR, Math.min(G.TARGET + 24, v)); st.bpm = bpm; store.save(); $('#bpmLbl').textContent = `🥁 ${bpm}`; if (loop) loopTo(G, item, bpm); };
  $('#slower').onclick = () => setBpm(bpm - STEP);
  $('#faster').onclick = () => setBpm(bpm + STEP);
  $('#back').onclick = () => { stopLoop(); stopSpeaking(); gameMenu(G, p, onExit, log); };
  const go = it => it && itemScreen(G, p, it, onExit, log, null, { listen: true });
  $('#prevItem').onclick = () => go(prev);
  $('#nextItem').onclick = () => go(next);
  $('#listen').onclick = async () => {
    if (loop) stopLoop(); else { await audio.init(); stopSpeaking(); loopTo(G, item, bpm); }
    listenBtn();
  };
  $('#play').onclick = async () => {
    if (G.kitOnly && p.settings.surface !== 'kit') { say('את המשחק הזה מנגנים על תופים חשמליים. אבא או אמא יכולים לבחור "תופים חשמליים" באזור ההורים.'); return; }
    stopLoop(); $$('#ctl button, #back, .itemnav button').forEach(b => b.disabled = true);
    await audio.init(); stopSpeaking();
    const hadCalib = !!store.calib(p);
    if (!await prepareMic(p) || !hadCalib) return itemScreen(G, p, item, onExit, log); // calibration replaced the screen
    const m = await playTake(G, p, item, bpm, { bars: BARS });
    if (!m) return itemScreen(G, p, item, onExit, log);
    itemScreen(G, p, item, onExit, log, afterRound(G, p, item, bpm, m, log));
  };
  const btn = $('#listen');
  if (listen || loop) audio.init().then(() => { if (document.contains(btn)) { loopTo(G, item, bpm); listenBtn(); } });
  listenBtn();
  if (r) say(r.line, { mood: r.m.stars >= 2 ? 'cheer' : null }).then(() => mood(null));
  else say(item.firstSay || G.firstSay);
}

// Opens one pattern straight from a link (the practice notebook's QR codes). No sound until the child taps:
// a page opened by a scan has had no tap yet, so the browser would keep the audio muted.
export function openItem(G, p, id, onExit) {
  const item = G.items.find(x => x.id === id); if (!item) return false;
  itemScreen(G, p, item, onExit, { ts: Date.now(), rounds: 0, xp: 0, best: 0, seconds: 0 });
  return true;
}

// Moves the playhead (and the big count, if the game shows one) to an 8th-note slot.
function showSlot(G, slot) {
  $$('.bgrid [data-col]').forEach(e => e.classList.toggle('on', +e.dataset.col === slot));
  const sc = $('#saycount'); if (sc) sc.textContent = slot < 0 ? '' : G.counts[slot];
}

// The listening loop: plays a pattern on the synth kit, bar after bar, until stopped.
// loopTo() switches it to another pattern or tempo on the spot, starting a fresh bar.
let loop = null;
function loopTo(G, item, bpm) {
  const fresh = !loop;
  if (fresh) {
    loop = { raf: 0, timer: 0 };
    document.body.dataset.awake = '1'; keepAwake(true);
  } else if (loop.item === item && loop.bpm === bpm) return;
  else audio.stopAll(); // drop what was already scheduled for the old pattern
  const L = loop, outLat = (audio.ctx.outputLatency || audio.ctx.baseLatency) || 0;
  Object.assign(L, { G, item, bpm, iv: 30 / bpm, t0: audio.now() + (fresh ? 0.25 : 0.12), next: 0, lastSlot: -1 });
  const schedule = () => { // keep about half a second scheduled ahead
    if (audio.scheduled.length > 400) audio.scheduled = audio.scheduled.slice(-100); // older sounds have finished
    for (; L.t0 + L.next * L.iv < audio.now() + 0.5; L.next++) {
      const t = L.t0 + L.next * L.iv, s = L.next % 8;
      if (s % 2 === 0) audio.click(t, s === 0);
      L.item.rows.forEach(r => { if (r.on.includes(s)) audio.drum(t, r.cls); });
    }
  };
  const draw = () => {
    const slot = Math.floor((audio.now() - outLat - L.t0) / L.iv);
    if (slot >= 0 && slot !== L.lastSlot) { showSlot(L.G, slot % 8); L.lastSlot = slot; }
    L.raf = requestAnimationFrame(draw);
  };
  clearInterval(L.timer); cancelAnimationFrame(L.raf);
  schedule(); draw();
  L.timer = setInterval(schedule, 100);
}
function stopLoop() {
  if (!loop) return;
  clearInterval(loop.timer); cancelAnimationFrame(loop.raf); audio.stopAll();
  loop = null; showSlot({ counts: [] }, -1);
  document.body.dataset.awake = ''; keepAwake(false);
}

async function prepareMic(p) {
  const r = await ensureMic(p);
  if (!r.ok) {
    render(`${coachHTML('')}<div class="card col">${micErrorHTML(r.reason)}<div class="row"><button class="btn" id="back">חזרה</button></div></div>`);
    say('אני צריך את המיקרופון כדי לשמוע אותך. בקש עזרה מאבא או אמא.');
    await new Promise(res => $('#back').onclick = res);
    return false;
  }
  if (!store.calib(p) && !await calibrationFlow(p)) return false;
  applyCalib(p);
  return true;
}

// Grades one take. Resolves with the grader's metrics, or null if stopped.
function playTake(G, p, item, bpm, { bars = BARS }) {
  return new Promise(resolve => {
    const c = store.calib(p) || { latency: 0.08, bleed: 0 }, beatLen = 60 / bpm, iv = beatLen / 2;
    const t0 = audio.now() + 0.5 + COUNT_IN * beatLen;
    const cyc = G.cyc(item), notes = [];
    for (let b = 0; b < bars; b++) cyc.forEach((x, i) => notes.push({ k: notes.length, t: t0 + (b * 8 + x.col) * iv, hand: x.hand, acc: x.acc, pos: i, col: x.col, match: null }));
    const clicks = []; for (let b = -COUNT_IN; b < bars * 4; b++) clicks.push({ t: t0 + b * beatLen, strong: ((b % 4) + 4) % 4 === 0, countIn: b < 0, n: -b });
    const round = { notes, clicks, iv, beat: beatLen, t0, end: t0 + bars * 8 * iv, cycleLen: cyc.length, cyc, dynMode: item.dyn || G.dyn || 'all' };
    applyCalib(p);
    audio.config({ refractory: Math.max(0.035, iv * 0.45), enabled: true });
    // only the metronome while grading, unless headphones keep the kit out of the mic
    clicks.forEach(k => audio.click(k.t, k.strong));
    const kit = p.settings.surface === 'kit' && audio.input === 'midi';
    if (p.settings.headphones && !kit) for (let s = 0; s < bars * 8; s++) item.rows.forEach(r => { if (r.on.includes(s % 8)) audio.drum(t0 + s * iv, r.cls, 0.6); });
    if (window.__ritmo && window.__ritmo.onRound) window.__ritmo.onRound(round);
    document.body.dataset.awake = '1'; keepAwake(true);
    const opts = { latency: c.latency, bleed: p.settings.headphones ? 0 : c.bleed, hitLevel: c.hitLevel || 0 };
    // an electronic kit says which drum each hit was, so every row of the grid is graded on its own
    const g = kit ? new KitGrader(G, item, round, bars, opts) : new Grader(round, opts);
    const mark = (col, j, row) => {
      const el = document.querySelector(`[data-res="${col}"]`); // the dot under a column shows its worst hit
      if (el && (!el.dataset.j || RANK[j] >= RANK[el.dataset.j])) { el.className = 'res ' + j; el.dataset.j = j; }
      const cell = row && document.querySelector(`.bgrid:not(.mini) i.${row}[data-col="${col}"]`); if (cell) cell.dataset.j = j;
    };
    const offOn = audio.onOnset(o => { const r = g.onset(o); if (r && !r.extra) mark(r.note.col, r.judgement, r.note.row); });
    const missT = setInterval(() => g.missesUntil(audio.now()).forEach(nt => mark(nt.col, 'miss', nt.row)), 80);
    const outLat = (audio.ctx.outputLatency || audio.ctx.baseLatency) || 0;
    let raf = 0, lastSlot = -1;
    const draw = () => {
      const now = audio.now() - outLat, cnt = $('#bcount');
      if (now < t0) { const k = [...clicks].reverse().find(x => x.countIn && x.t <= now); if (cnt) cnt.textContent = k ? k.n : ''; }
      else {
        if (cnt) cnt.textContent = '';
        const slot = Math.floor((now - t0) / iv);
        if (slot !== lastSlot && slot < bars * 8) {
          if (slot % 8 === 0) { $$('.res').forEach(e => { e.className = 'res'; delete e.dataset.j; }); $$('.bgrid i[data-j]').forEach(e => delete e.dataset.j); }
          showSlot(G, slot % 8);
          lastSlot = slot;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    $('#lastResult')?.remove(); $('#ctl').innerHTML = `<div class="row" style="justify-content:center"><span class="chip tnum">🥁 ${bpm}</span><button class="btn" id="stop">⏹ עצור</button></div>`;
    let finished = false;
    const done = val => {
      if (finished) return; finished = true;
      cancelAnimationFrame(raf); offOn(); clearInterval(missT); clearTimeout(endT); audio.config({ enabled: true });
      document.body.dataset.awake = ''; keepAwake(false);
      resolve(val);
    };
    $('#stop').onclick = () => { audio.stopAll(); done(null); };
    const endT = setTimeout(() => {
      const secs = round.end - (t0 - COUNT_IN * beatLen);
      store.addPracticeTime(p, secs); store.save();
      const m = Object.assign(g.finalize({ surface: p.settings.surface }), { secs });
      if (G.analyze) G.analyze(kit ? { notes: g.notes, iv } : round, m);
      done(m);
    }, (round.end - audio.now() + 0.6) * 1000);
  });
}

const RANK = { perfect: 0, good: 1, early: 2, late: 2, miss: 3 };
// which kit drums count for a grid row (a crash or ride can stand in for the hi-hat)
const ACCEPT = { hat: ['hat', 'ride', 'crash'], snare: ['snare'], kick: ['kick'], ride: ['ride', 'hat'], crash: ['crash', 'ride'],
  tom1: ['tom1'], tom2: ['tom2'], tom3: ['tom3', 'tom4'], pedal: ['pedal'] };
// a foot resting on the hi-hat pedal can "chick" by accident: not an extra stroke unless the game grades that pedal
const FOOT_NOISE = ['pedal'];

// Grades a take on an electronic kit: one Grader per grid row, fed only that row's drum, then one combined result.
class KitGrader {
  constructor(G, item, base, bars, opts) {
    this.extra = 0;
    this.parts = item.rows.filter(r => r.on.length).map(r => {
      const on = [...r.on].sort((a, b) => a - b), notes = [];
      for (let b = 0; b < bars; b++) on.forEach((col, i) => notes.push({ k: notes.length, t: base.t0 + (b * 8 + col) * base.iv, hand: r.cls === 'kick' ? 'L' : 'R', acc: false, pos: i, col, row: r.cls, match: null }));
      const cyc = on.map(col => ({ col, hand: 'R', acc: false }));
      const round = { ...base, notes, cycleLen: cyc.length, cyc, dynMode: r.cls === 'hat' ? 'all' : 'none' };
      return { cls: r.cls, accept: (G.accept && G.accept[r.cls]) || ACCEPT[r.cls] || [r.cls], g: new Grader(round, opts), round };
    });
  }
  get notes() { return this.parts.flatMap(x => x.round.notes); }
  onset(o) {
    // a tom hit names its pad (tom1, tom2 ...) as well as 'tom', so a row can ask for one tom or any
    const part = this.parts.find(x => x.accept.includes(o.pad)) || this.parts.find(x => x.accept.includes(o.drum));
    if (!part) {
      if (FOOT_NOISE.includes(o.drum)) return null;
      if (o.time > this.parts[0].round.t0 - 0.2) this.extra++; return { extra: true };
    }
    return part.g.onset(o);
  }
  missesUntil(now) { return this.parts.flatMap(x => x.g.missesUntil(now)); }
  finalize(o) {
    const ms = this.parts.map(x => ({ cls: x.cls, m: x.g.finalize(o) })), total = ms.reduce((a, x) => a + x.m.total, 0);
    const w = f => ms.reduce((a, x) => a + f(x.m) * x.m.total, 0) / total;
    const cnt = { perfect: 0, good: 0, early: 0, late: 0, miss: 0, extra: this.extra };
    ms.forEach(x => ['perfect', 'good', 'early', 'late', 'miss', 'extra'].forEach(k => cnt[k] += k === 'extra' ? x.m.cnt.extra : x.m.cnt[k]));
    const score = Math.max(0, Math.round(w(m => m.score) - Math.min(10, this.extra / total * 30)));
    // the weakest drum first, when one clearly lags behind the others
    const sorted = [...ms].sort((a, b) => a.m.score - b.m.score), weak = [];
    if (ms.length > 1 && sorted[0].m.score < 80 && sorted[sorted.length - 1].m.score - sorted[0].m.score >= 10) weak.push('kit_' + sorted[0].cls);
    ms.forEach(x => x.m.weak.forEach(k => { if (!weak.includes(k)) weak.push(k); }));
    return {
      score, cnt, total, timingAcc: +w(m => m.timingAcc).toFixed(3), meanOff: +w(m => m.meanOff).toFixed(4), sd: +w(m => m.sd).toFixed(4),
      consistency: +w(m => m.consistency).toFixed(3), dyn: { drums: Object.fromEntries(ms.map(x => [x.cls, x.m.score])) }, dynScore: null, weak,
      stars: score >= 90 ? 3 : score >= 75 ? 2 : score >= 60 ? 1 : 0,
    };
  }
}

// a drummer whose bass drum is on the weaker foot (right-handed on a left-handed kit, or the other way) starts
// patterns with a bass part a little slower
const hasKick = item => item.rows.some(r => r.cls === 'kick' && r.on.length);
export const startOf = (G, p, item) => store.weakBass(p) && hasKick(item) ? Math.max(G.FLOOR, G.START - 8) : G.START;
const WEAK_BASS_TIP = 'הבס ברגל החלשה שלך, וזה בסדר: תנגן רק את הבס כמה פעמים לאט (יש תרגילים לזה במשחק "רגליים"), ואז תוסיף את הידיים.';

function afterRound(G, p, item, bpm, m, log) {
  const st = gameState(G, p, item.id), before = st.stars;
  st.plays++; st.lastTs = Date.now(); st.best = Math.max(st.best, m.score);
  if (bpm >= startOf(G, p, item)) st.stars = Math.max(st.stars, m.stars);
  let decision = null;
  if (m.score >= SPEEDUP_SCORE && bpm < G.TARGET) { st.bpm = bpm + speedUp(bpm, G.TARGET, m.score); decision = 'faster'; }
  else if (m.score < 55 && bpm > G.FLOOR) { st.bpm = bpm - STEP; decision = 'slower'; }
  else st.bpm = bpm;
  const xp = Math.round(m.score / 10) + m.stars * 2; p.xp += xp;
  log.rounds++; log.xp += xp; log.best = Math.max(log.best, m.score); log.seconds += m.secs;
  store.addRound(p, { ts: Date.now(), skill: item.id, bpm, score: m.score, weak: m.weak, kind: G.kind, cnt: m.cnt, meanOff: m.meanOff, sd: m.sd, dyn: m.dyn });
  store.save();
  if (m.stars >= 2) { audio.sfx('win'); if (m.stars === 3) confetti(70); } else if (m.stars === 0) audio.sfx('oops'); else audio.sfx('soft');
  const praise = m.stars === 3 ? G.praise3 : m.stars === 2 ? 'יפה מאוד!' : m.stars === 1 ? 'לא רע, יש התקדמות!' : 'זה בסדר, ככה לומדים.';
  const w = m.weak[0], tip0 = w ? G.tips[w] || (TIPS[w] && TIPS[w].say) || '' : '';
  const tip = w === 'kit_kick' && store.weakBass(p) ? WEAK_BASS_TIP : tip0;
  const nx = G.items[item.n];
  const next = st.stars >= 2 && before < 2 && nx ? ` הבא בתור: ${G.word} ${nx.n}.` : '';
  return { m, xp, decision, nextBpm: st.bpm, line: [praise, tip, next.trim()].filter(Boolean).join(' ') };
}

function resultHTML({ m, xp, decision, nextBpm }) {
  const C = 2 * Math.PI * 52, col = m.score >= 75 ? 'var(--mint)' : m.score >= 60 ? 'var(--sun)' : 'var(--berry)';
  return `<div class="card col" id="lastResult">
    <div class="fb">
      <svg class="ring" viewBox="0 0 130 130" aria-label="ציון ${m.score}"><circle class="bg" cx="65" cy="65" r="52"/>
        <circle class="fg" id="ringFg" cx="65" cy="65" r="52" stroke="${col}" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 65 65)"/>
        <text x="65" y="74" text-anchor="middle" font-size="34">${m.score}</text></svg>
      <div class="col" style="gap:8px">
        <div>${starsHTML(m.stars)} <span class="chip" style="margin-inline-start:8px">+${xp} נק׳</span></div>
        <div class="jcounts"><div><b>${m.cnt.perfect}</b><span>מושלם</span></div><div><b>${m.cnt.good}</b><span>יופי</span></div>
          <div><b>${m.cnt.early}</b><span>מוקדם</span></div><div><b>${m.cnt.late}</b><span>מאוחר</span></div><div><b>${m.cnt.miss}</b><span>פספוס</span></div></div>
      </div>
    </div>
    ${decision === 'faster' ? `<div class="decision">🐇 מעולה! בפעם הבאה קצת יותר מהר: ${nextBpm}</div>` : decision === 'slower' ? `<div class="decision">🐢 נוריד קצת מהירות: ${nextBpm}</div>` : ''}
  </div>`;
}
