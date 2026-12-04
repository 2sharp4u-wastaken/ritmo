// Rock beats: a separate game next to the coach's path. Twenty one-bar grooves in 8th notes:
// cymbal on every 8th, snare on 2 and 4, and a bass-drum part that changes from beat to beat.
// One microphone can't tell the drums apart, so a beat is graded as one stream of strokes
// (every 8th, wherever any drum plays), and slots with snare or bass should sound louder.
import { audio } from './audio.js';
import { Grader, TIPS } from './grader.js';
import { speedUp, SPEEDUP_SCORE } from './coach.js';
import * as store from './store.js';
import { render, coachHTML, say, mood, $, $$, esc, sleep, confetti, keepAwake, starsHTML, stopSpeaking } from './ui.js';
import { calibrationFlow, ensureMic, applyCalib, micErrorHTML } from './calib.js';

// Bass-drum 8th-note slots per beat (0 = "1", 1 = "and", ... 7 = "4 and").
const BASS = [[0, 2, 4, 6], [0, 4], [0, 4, 5], [0, 1, 4], [0, 1, 4, 5], [0, 3, 4], [0, 4, 7], [0, 3, 4, 7], [0, 3, 4, 5], [0, 3, 4, 5, 7],
  [0, 1, 3, 4], [0, 1, 3, 4, 7], [0, 1, 3, 4, 5], [0, 1, 3, 4, 5, 7], [0, 3, 7], [0, 3, 5], [0, 5, 7], [0, 3, 5, 7], [0, 1, 5, 7], [0, 1, 3, 5, 7]];
const SNARE = [2, 6];
export const BEATS = BASS.map((bass, i) => ({ id: 'rock' + (i + 1), n: i + 1, title: `מקצב רוק ${i + 1}`, bass }));
export const BEAT_BY_ID = Object.fromEntries(BEATS.map(b => [b.id, b]));

const START = 60, TARGET = 96, FLOOR = 48, STEP = 4, BARS = 4, COUNT_IN = 4;
const COUNTS = ['1', '+', '2', '+', '3', '+', '4', '+'];
const TIP = {
  extra: 'שמעתי מכות כפולות. כשמכים ביחד במצילה ובסנר או בבס, שינחתו בדיוק באותו רגע.',
  accent: 'הסנר והבס צריכים להישמע חזק יותר מהמצילה לבד. תן לסנר מכה חזקה ב-2 וב-4!',
};

export function beatState(p, id) {
  p.beats = p.beats || {};
  if (!p.beats[id]) p.beats[id] = { bpm: null, best: 0, stars: 0, plays: 0, lastTs: 0 };
  return p.beats[id];
}
const nextBeat = p => BEATS.find(b => beatState(p, b.id).stars < 2) || null;

function gridHTML(beat, mini = false) {
  const rows = [['hat', 'מצילה', k => true], ['snare', 'סנר', k => SNARE.includes(k)], ['kick', 'בס', k => beat.bass.includes(k)]];
  const cells = (cls, f) => COUNTS.map((_, k) => `<i class="${cls} ${f(k) ? 'x' : ''}" data-col="${k}"></i>`).join('');
  return `<div class="bgrid${mini ? ' mini' : ''}" dir="ltr">
    ${mini ? '' : `<span></span>${COUNTS.map((c, k) => `<b data-col="${k}">${c}</b>`).join('')}`}
    ${rows.map(([cls, name, f]) => `${mini ? '' : `<span>${name}</span>`}${cells(cls, f)}`).join('')}
    ${mini ? '' : `<span></span>${COUNTS.map((_, k) => `<i class="res" data-res="${k}"></i>`).join('')}`}
  </div>`;
}

// ---------- menu ----------
export function beatsMenu(p, onExit, log = { ts: Date.now(), rounds: 0, xp: 0, best: 0, seconds: 0 }) {
  const rec = nextBeat(p), total = BEATS.reduce((a, b) => a + beatState(p, b.id).stars, 0);
  const line = rec ? (beatState(p, rec.id).plays ? `ממשיכים עם מקצב ${rec.n}?` : `בוא ננגן מקצבי רוק! מתחילים ממקצב ${rec.n}.`) : 'כל המקצבים עם כוכבים! נסה להגיע לשלושה כוכבים בכולם.';
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="חזרה">→</button><h2 class="grow">🎸 מקצבי רוק</h2><span class="chip">⭐ ${total} / ${BEATS.length * 3}</span></div>
    ${coachHTML(line)}
    <p class="muted small">יד ימין על המצילה בכל שמינית, יד שמאל על הסנר ב-2 וב-4, ורגל על הבס. אני שומע את הזמן של כל מכה, ומצפה שהסנר והבס יישמעו חזק יותר.</p>
    <div class="beatlist">${BEATS.map(b => { const st = beatState(p, b.id);
      return `<button class="beatcard ${rec && rec.id === b.id ? 'now' : ''}" data-beat="${b.id}"><span class="num">${b.n}</span>${gridHTML(b, true)}
        <span class="meta">${starsHTML(st.stars)}<small>${st.plays ? `🥁 ${st.bpm || START}` : 'חדש'}</small></span></button>`; }).join('')}</div>`);
  say(line);
  $('#back').onclick = () => { finishLog(p, log); onExit(); };
  $$('[data-beat]').forEach(b => b.onclick = () => beatScreen(p, BEAT_BY_ID[b.dataset.beat], onExit, log));
}

function finishLog(p, log) {
  if (log.rounds) store.finishSession(p, { ts: log.ts, dur: Math.round(log.seconds), rounds: log.rounds, xp: log.xp, best: log.best, events: [], beats: true });
}

// ---------- one beat ----------
function beatScreen(p, beat, onExit, log, result = null, quiet = false) {
  const st = beatState(p, beat.id);
  let bpm = st.bpm || START;
  const r = result;
  render(`
    <div class="row"><button class="iconbtn" id="back" aria-label="כל המקצבים">→</button><h2 class="grow">מקצב ${beat.n}</h2>${starsHTML(st.stars)}</div>
    ${coachHTML('')}
    <div class="stagecard">
      <div class="hwinfo"><span>${esc(beat.title)}</span><span class="tnum">${st.best ? `הכי טוב: ${st.best}` : ''}</span></div>
      <div class="bstage">${gridHTML(beat)}<div class="bcount" id="bcount"></div></div>
      <p class="lookhint">ספירה: 1 ו 2 ו 3 ו 4 ו. ✕ = מצילה, ● = סנר ובס.</p>
    </div>
    ${r ? resultHTML(r) : ''}
    <div class="col" id="ctl" style="align-items:center">
      <div class="row" style="justify-content:center"><button class="btn" id="slower" aria-label="לאט יותר">🐢 −</button><span class="chip tnum" id="bpmLbl">🥁 ${bpm}</span><button class="btn" id="faster" aria-label="מהר יותר">+ 🐇</button></div>
      <div class="row" style="justify-content:center"><button class="btn" id="listen">🔊 להקשיב</button><button class="btn primary huge" id="play">${r ? 'עוד פעם' : 'לנגן!'}</button></div>
    </div>`);
  if (r) requestAnimationFrame(() => { const f = $('#ringFg'); if (f) f.style.strokeDashoffset = 2 * Math.PI * 52 * (1 - r.m.score / 100); });
  const setBpm = v => { bpm = Math.max(FLOOR, Math.min(TARGET + 24, v)); st.bpm = bpm; store.save(); $('#bpmLbl').textContent = `🥁 ${bpm}`; };
  $('#slower').onclick = () => setBpm(bpm - STEP);
  $('#faster').onclick = () => setBpm(bpm + STEP);
  $('#back').onclick = () => { stopSpeaking(); beatsMenu(p, onExit, log); };
  const busy = on => $$('#ctl button, #back').forEach(b => b.disabled = on);
  $('#listen').onclick = async () => {
    busy(true); await audio.init(); stopSpeaking();
    await listenLoop(beat, bpm);
    beatScreen(p, beat, onExit, log, null, true);
  };
  $('#play').onclick = async () => {
    busy(true); await audio.init(); stopSpeaking();
    const hadCalib = !!store.calib(p);
    if (!await prepareMic(p) || !hadCalib) return beatScreen(p, beat, onExit, log, null, true); // calibration replaced the screen
    const m = await playBeat(p, beat, bpm, { bars: BARS });
    if (!m) return beatScreen(p, beat, onExit, log, null, true);
    beatScreen(p, beat, onExit, log, afterRound(p, beat, bpm, m, log));
  };
  if (r) say(r.line, { mood: r.m.stars >= 2 ? 'cheer' : null }).then(() => mood(null));
  else if (!quiet && !st.plays) say('קודם תקשיב איך המקצב נשמע, ואז תנגן איתי.');
}

// Plays the beat on the synth kit, bar after bar, until the child presses stop.
function listenLoop(beat, bpm) {
  return new Promise(resolve => {
    const iv = 30 / bpm, t0 = audio.now() + 0.25, outLat = (audio.ctx.outputLatency || audio.ctx.baseLatency) || 0;
    let next = 0, raf = 0, lastSlot = -1;
    const schedule = () => { // keep about half a second of the beat scheduled ahead
      if (audio.scheduled.length > 400) audio.scheduled = audio.scheduled.slice(-100); // older sounds have finished
      for (; t0 + next * iv < audio.now() + 0.5; next++) {
        const t = t0 + next * iv, s = next % 8;
        if (s % 2 === 0) audio.click(t, s === 0);
        audio.drum(t, 'hat'); if (SNARE.includes(s)) audio.drum(t, 'snare'); if (beat.bass.includes(s)) audio.drum(t, 'kick');
      }
    };
    const draw = () => {
      const slot = Math.floor((audio.now() - outLat - t0) / iv);
      if (slot >= 0 && slot !== lastSlot) { $$('.bgrid [data-col]').forEach(e => e.classList.toggle('on', +e.dataset.col === slot % 8)); lastSlot = slot; }
      raf = requestAnimationFrame(draw);
    };
    schedule(); draw();
    const timer = setInterval(schedule, 100);
    document.body.dataset.awake = '1'; keepAwake(true);
    $('#lastResult')?.remove(); $('#ctl').innerHTML = `<div class="row" style="justify-content:center"><span class="chip tnum">🥁 ${bpm}</span><button class="btn primary" id="stop">⏹ עצור</button></div>`;
    $('#stop').onclick = () => {
      clearInterval(timer); cancelAnimationFrame(raf); audio.stopAll();
      document.body.dataset.awake = ''; keepAwake(false);
      resolve();
    };
  });
}

async function prepareMic(p) {
  const r = await ensureMic();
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

// Plays (demo) or grades one take. Resolves with the grader's metrics, {demo:true}, or null if stopped.
function playBeat(p, beat, bpm, { demo = false, bars = BARS }) {
  return new Promise(resolve => {
    const c = store.calib(p) || { latency: 0.08, bleed: 0 }, beatLen = 60 / bpm, iv = beatLen / 2;
    const t0 = audio.now() + 0.5 + COUNT_IN * beatLen, n = bars * 8;
    const cyc = COUNTS.map((_, k) => ({ hand: 'R', acc: SNARE.includes(k) || beat.bass.includes(k) }));
    const notes = Array.from({ length: n }, (_, k) => ({ k, t: t0 + k * iv, hand: 'R', acc: cyc[k % 8].acc, pos: k % 8, match: null }));
    const clicks = []; for (let b = -COUNT_IN; b < bars * 4; b++) clicks.push({ t: t0 + b * beatLen, strong: ((b % 4) + 4) % 4 === 0, countIn: b < 0, n: -b });
    const round = { notes, clicks, iv, beat: beatLen, t0, end: t0 + n * iv, cycleLen: 8, cyc };
    if (!demo) applyCalib(p);
    audio.config({ refractory: Math.max(0.035, iv * 0.45), enabled: !demo });
    // demo plays the kit; while grading only the metronome, unless headphones keep the kit out of the mic
    clicks.forEach(k => audio.click(k.t, k.strong));
    if (demo || p.settings.headphones) notes.forEach(nt => {
      const s = nt.pos, v = demo ? 1 : 0.6;
      audio.drum(nt.t, 'hat', v); if (SNARE.includes(s)) audio.drum(nt.t, 'snare', v); if (beat.bass.includes(s)) audio.drum(nt.t, 'kick', v);
    });
    if (window.__ritmo && window.__ritmo.onRound && !demo) window.__ritmo.onRound(round);
    document.body.dataset.awake = '1'; keepAwake(true);
    const g = new Grader(round, { latency: c.latency, bleed: p.settings.headphones ? 0 : c.bleed, hitLevel: c.hitLevel || 0 });
    const mark = (k, j) => { const el = document.querySelector(`[data-res="${k % 8}"]`); if (el) el.className = 'res ' + j; };
    const offOn = demo ? () => {} : audio.onOnset(o => { const r = g.onset(o); if (r && !r.extra) mark(r.note.k, r.judgement); });
    const missT = demo ? 0 : setInterval(() => g.missesUntil(audio.now()).forEach(nt => mark(nt.k, 'miss')), 80);
    const outLat = (audio.ctx.outputLatency || audio.ctx.baseLatency) || 0;
    let raf = 0, lastSlot = -1;
    const draw = () => {
      const now = audio.now() - outLat, cnt = $('#bcount');
      if (now < t0) { const k = [...clicks].reverse().find(x => x.countIn && x.t <= now); if (cnt) cnt.textContent = k ? k.n : ''; }
      else {
        if (cnt) cnt.textContent = '';
        const slot = Math.floor((now - t0) / iv);
        if (slot !== lastSlot && slot < n) {
          if (slot % 8 === 0) $$('.res').forEach(e => e.className = 'res');
          $$('.bgrid [data-col]').forEach(e => e.classList.toggle('on', +e.dataset.col === slot % 8));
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
      done(demo ? { demo: true, secs } : Object.assign(g.finalize({ surface: p.settings.surface }), { secs }));
    }, (round.end - audio.now() + 0.6) * 1000);
  });
}

function afterRound(p, beat, bpm, m, log) {
  const st = beatState(p, beat.id), before = st.stars;
  st.plays++; st.lastTs = Date.now(); st.best = Math.max(st.best, m.score);
  if (bpm >= START) st.stars = Math.max(st.stars, m.stars);
  let decision = null;
  if (m.score >= SPEEDUP_SCORE && bpm < TARGET) { st.bpm = bpm + speedUp(bpm, TARGET, m.score); decision = 'faster'; }
  else if (m.score < 55 && bpm > FLOOR) { st.bpm = bpm - STEP; decision = 'slower'; }
  else st.bpm = bpm;
  const xp = Math.round(m.score / 10) + m.stars * 2; p.xp += xp;
  log.rounds++; log.xp += xp; log.best = Math.max(log.best, m.score); log.seconds += m.secs;
  store.addRound(p, { ts: Date.now(), skill: beat.id, bpm, score: m.score, weak: m.weak, kind: 'beat', cnt: m.cnt, meanOff: m.meanOff, sd: m.sd, dyn: m.dyn });
  store.save();
  if (m.stars >= 2) { audio.sfx('win'); if (m.stars === 3) confetti(70); } else if (m.stars === 0) audio.sfx('oops'); else audio.sfx('soft');
  const praise = m.stars === 3 ? 'וואו! מתופף רוק אמיתי!' : m.stars === 2 ? 'יפה מאוד!' : m.stars === 1 ? 'לא רע, יש התקדמות!' : 'זה בסדר, ככה לומדים.';
  const w = m.weak[0], tip = w ? TIP[w] || TIPS[w].say : '';
  const next = st.stars >= 2 && before < 2 && BEATS[beat.n] ? ` הבא בתור: מקצב ${beat.n + 1}.` : '';
  return { m, xp, decision, nextBpm: st.bpm, line: `${praise} ${tip}${next}`.trim() };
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
