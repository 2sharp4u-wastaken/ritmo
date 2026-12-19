// Shared UI: rendering helpers, the coach mascot and its voice, confetti, toasts, dialogs.

export const app = document.getElementById('app');
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function render(html) { stopSpeaking(); app.innerHTML = html; window.scrollTo(0, 0); }

// ---------- left-handed drummers ----------
// Inside the app 'R' always means the lead hand and 'L' the other one, and the texts are written for a right-handed
// drummer on a right-handed kit. Two things can flip what the child sees:
//  - hands: a left-handed drummer leads with the left hand (ימין<->שמאל about hands, R<->L letters, highway lanes);
//  - feet and sides: the kit's setup decides which foot plays the bass and on which side the drums are
//    ("רגל ימין", "בצד שמאל"). On a pad the sides simply follow the drummer.
// One observer does it for all screens; [data-nomirror] keeps a part as is (the recorder is held the same way by everyone).
let lefty = false, feetFlip = false, obs = null;
const WORD = { 'ימינה': 'שמאלה', 'שמאלה': 'ימינה', 'ימנית': 'שמאלית', 'שמאלית': 'ימנית', 'ימני': 'שמאלי', 'שמאלי': 'ימני', 'ימין': 'שמאל', 'שמאל': 'ימין' };
const WORD_RE = /([בוהלמש]?(?:רגל|צד)\s+)?(ימינה|שמאלה|ימנית|שמאלית|ימני|שמאלי|ימין|שמאל)/g, LETTER_RE = /(^|[^A-Za-z])([RL]+)(?![A-Za-z])/g;
export const mirrorText = s => {
  s = s.replace(WORD_RE, (m, foot, w) => (foot || '') + ((foot ? feetFlip : lefty) ? WORD[w] : w));
  return lefty ? s.replace(LETTER_RE, (m, pre, rl) => pre + rl.replace(/[RL]/g, c => c === 'R' ? 'L' : 'R')) : s;
};
export const isLefty = () => lefty;
export const shownHand = h => lefty && (h === 'R' || h === 'L') ? (h === 'R' ? 'L' : 'R') : h;
const seen = new WeakMap();
function fixText(n) {
  if (seen.get(n) === n.nodeValue) return;
  const el = n.parentElement;
  if (!el || el.closest('[data-nomirror],script,style,textarea')) { seen.set(n, n.nodeValue); return; }
  const v = mirrorText(n.nodeValue); seen.set(n, v); if (v !== n.nodeValue) n.nodeValue = v;
}
function fixAttrs(el) {
  if (el.closest('[data-nomirror]')) return;
  for (const a of ['aria-label', 'title', 'placeholder']) { const v = el.getAttribute(a); if (v) { const m = mirrorText(v); if (m !== v) el.setAttribute(a, m); } }
}
function fixTree(root) {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1) return;
  fixAttrs(root); root.querySelectorAll('[aria-label],[title],[placeholder]').forEach(fixAttrs);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) fixText(t);
}
export function setMirror(hands, feet = hands) {
  hands = !!hands; feet = !!feet; document.body.classList.toggle('lefty', hands);
  if (hands === lefty && feet === feetFlip) return;
  const was = lefty || feetFlip;
  lefty = hands; feetFlip = feet;
  // texts already flipped can't be flipped back in place; going back to fewer flips redraws from a clean page
  if (was) { obs && obs.disconnect(); obs = null; if (document.readyState === 'complete' && app.childElementCount) { location.reload(); return; } }
  if (hands || feet) {
    fixTree(document.body);
    obs = new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') fixText(m.target); else m.addedNodes.forEach(fixTree); } });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  } else { obs && obs.disconnect(); obs = null; }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- mascot: "ריתמו", a snare drum with sticks ----------
export function mascotSVG() {
  return `<svg viewBox="0 0 120 134" aria-hidden="true">
  <ellipse cx="60" cy="128" rx="38" ry="5" fill="#000" opacity=".12"/>
  <g class="m-body">
    <g class="m-armL"><path d="M22 70 Q8 60 6 44" stroke="#F2C28B" stroke-width="7" stroke-linecap="round" fill="none"/><line x1="6" y1="44" x2="-6" y2="14" stroke="#B9824A" stroke-width="5" stroke-linecap="round"/><circle cx="-6" cy="14" r="4.5" fill="#E8D2B0"/></g>
    <g class="m-armR"><path d="M98 70 Q112 60 114 44" stroke="#F2C28B" stroke-width="7" stroke-linecap="round" fill="none"/><line x1="114" y1="44" x2="126" y2="14" stroke="#B9824A" stroke-width="5" stroke-linecap="round"/><circle cx="126" cy="14" r="4.5" fill="#E8D2B0"/></g>
    <rect x="20" y="44" width="80" height="70" rx="12" fill="#FF7324"/>
    <path d="M20 58 L100 58 M20 100 L100 100" stroke="#C4520F" stroke-width="3"/>
    <path d="M28 58 L44 100 L60 58 L76 100 L92 58" stroke="#FFD7BD" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
    <ellipse cx="60" cy="44" rx="40" ry="11" fill="#FFF6EC" stroke="#C9B8A4" stroke-width="3"/>
    <rect x="20" y="108" width="80" height="8" rx="4" fill="#C4520F"/>
    <g class="m-eyes">
      <ellipse cx="46" cy="76" rx="8" ry="9.5" fill="#fff"/><ellipse cx="74" cy="76" rx="8" ry="9.5" fill="#fff"/>
      <circle cx="47.5" cy="78" r="4.6" fill="#182544"/><circle cx="75.5" cy="78" r="4.6" fill="#182544"/>
      <circle cx="49" cy="76" r="1.6" fill="#fff"/><circle cx="77" cy="76" r="1.6" fill="#fff"/>
    </g>
    <ellipse cx="36" cy="90" rx="5" ry="3" fill="#FF9E9E" opacity=".7"/><ellipse cx="84" cy="90" rx="5" ry="3" fill="#FF9E9E" opacity=".7"/>
    <ellipse class="m-mouth" cx="60" cy="93" rx="7" ry="5" fill="#7A1E1E"/>
  </g></svg>`;
}
export function coachHTML(text = '', big = false) {
  return `<div class="coach ${big ? 'big' : ''}" id="coach"><div class="mascot" id="mascot">${mascotSVG()}</div>
    <div class="bubble"><span id="coachText">${esc(text)}</span></div></div>`;
}
export function mood(m) { const el = $('#mascot'); if (el) { el.classList.remove('cheer', 'think'); if (m) el.classList.add(m); } }

// ---------- voice ----------
let voiceCfg = { on: true, rate: 1 }, heVoice = null, lastLine = '';
export function setVoice(cfg) { voiceCfg = { ...voiceCfg, ...cfg }; }
// A voice the parent picked on this device ('' = automatic, '-' = none: let the browser choose by language).
let voiceChoice = ''; try { voiceChoice = localStorage.getItem('ritmo-voice') || ''; } catch (e) {}
export function hebrewVoices() { try { return speechSynthesis.getVoices().filter(v => /^(he|iw)/i.test(v.lang)); } catch (e) { return []; } }
export function voiceChoiceName() { return voiceChoice; }
export function chooseVoice(name) { voiceChoice = name; speechDead = false; voiceMode = 0; try { localStorage.removeItem('ritmo-voice-mode'); } catch (e) {} try { localStorage.setItem('ritmo-voice', name); } catch (e) {} pickVoice(); }
function pickVoice() {
  const he = hebrewVoices();
  heVoice = voiceChoice === '-' ? null : he.find(v => v.name === voiceChoice) || he.find(v => /female|carmit|google/i.test(v.name)) || he[0] || null;
}
try { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) {}
export function hasHebrewVoice() { return hebrewVoices().length > 0; }
// Browsers refuse speech until the first tap on the page. Until then the line is only shown, and that tap speaks it.
let speechLocked = !(navigator.userActivation?.hasBeenActive ?? true);
export function stopSpeaking() { sayId++; try { cancelSpeech(); } catch (e) {} const m = $('#mascot'); if (m) m.classList.remove('talking'); }

// Shows the line in the bubble and speaks it. Resolves when finished (or a reading-time fallback).
const SPEAK = false;
export function say(text, opts = {}) {
  lastLine = text;
  const t = $('#coachText'); if (t) t.textContent = text;
  const again = $('#sayAgain'); if (again) again.onclick = () => say(lastLine);
  if (opts.mood !== undefined) mood(opts.mood);
  const fallback = Math.min(9000, 900 + text.length * 55);
  // the coach no longer reads aloud: its lines are shown as text only
  if (!SPEAK || !voiceCfg.on || speechLocked || !('speechSynthesis' in window)) return sleep(opts.wait === false ? 0 : Math.min(fallback, 2500));
  return new Promise(res => {
    let done = false; const finish = () => { if (done) return; done = true; const m = $('#mascot'); if (m) m.classList.remove('talking'); res(); };
    const mine = ++sayId;
    // Some browsers (Chrome on Mac) accept a line and then never start it. If it hasn't started
    // in time, clear the stuck queue and retry with the next way of speaking; remember what works.
    const speak = () => {
      if (mine !== sayId) return finish();
      if (speechDead) return sleep(Math.min(fallback, 2500)).then(finish);
      let started = false, over = false, timer = 0;
      const next = () => {
        if (over || started || done) return; over = true; clearTimeout(timer);
        try { speechSynthesis.cancel(); } catch (e) {}
        if (mine !== sayId) return finish();
        if (++voiceMode > 2) { voiceMode = savedMode(); speechDead = true; return finish(); }
        setTimeout(speak, 150);
      };
      try {
        pickVoice();
        const u = new SpeechSynthesisUtterance(text.replace(/[>›]/g, ''));
        u.lang = 'he-IL'; if (heVoice && voiceMode < 2) u.voice = heVoice; u.rate = voiceCfg.rate; u.pitch = voiceMode === 0 ? 1.12 : 1;
        u.onstart = () => { started = true; if (voiceMode !== savedMode()) try { localStorage.setItem('ritmo-voice-mode', voiceMode); } catch (e) {} };
        u.onend = () => { if (!over) finish(); };
        u.onerror = e => { if (over) return; if (started || mine !== sayId || e.error === 'interrupted') finish(); else next(); };
        utter = u; // Chrome drops onend for utterances that get garbage-collected
        const m = $('#mascot'); if (m) m.classList.add('talking');
        speechSynthesis.resume(); // Chrome on Mac can get stuck paused and then speaks nothing
        speechSynthesis.speak(u);
        setTimeout(() => { if (!started && !over) unstick(); }, 700);
        setTimeout(() => { if (!started) next(); }, 2500);
        timer = setTimeout(() => { if (!over) finish(); }, fallback * 1.6 / voiceCfg.rate + 1500);
      } catch (e) { finish(); }
    };
    try {
      // Chrome on Mac silently drops an utterance spoken right after cancel(), so give it a moment.
      cancelSpeech();
      const wait = Math.max(0, lastCancel + 80 - Date.now());
      // Voices load late on Mac; without the Hebrew voice it reads with an English one, which says nothing.
      if (!speechSynthesis.getVoices().length && !waitedVoices) voicesReady(1500).then(() => setTimeout(speak, wait));
      else if (wait) setTimeout(speak, wait);
      else speak(); // synchronously, so iOS still counts it as part of the tap
    } catch (e) { finish(); }
  });
}
// Parents' voice test: tries a few ways of speaking and reports what the browser does with each,
// so a device that stays silent can be diagnosed.
export async function voiceTest(report) {
  if (!('speechSynthesis' in window)) return report('הדפדפן הזה לא תומך בדיבור.');
  sayId++; pickVoice(); speechDead = false;
  const he = hebrewVoices(), en = speechSynthesis.getVoices().find(v => /^en/i.test(v.lang) && v.localService) || null;
  const state = () => `speaking=${speechSynthesis.speaking}, pending=${speechSynthesis.pending}, paused=${speechSynthesis.paused}`;
  report(`${(navigator.userAgent.match(/(Chrome|Firefox|Version)\/[\d.]+/) || [''])[0]} · קולות: ${speechSynthesis.getVoices().length}, בעברית: ${he.map(v => v.name).join(', ') || 'אין'} · מצב: ${state()}`);
  const heText = 'שלום! ככה נשמע המאמן.';
  const tries = [
    ['1. ' + (heVoice ? heVoice.name : 'בלי קול') + ' כמו באפליקציה', heText, heVoice, 'he-IL', 1.12],
    ['2. ' + (he[0] ? he[0].name : 'בלי קול') + ' בגובה רגיל', heText, he[0] || null, 'he-IL', 1],
    ['3. בלי קול, רק שפה עברית', heText, null, 'he-IL', 1],
    ['4. אנגלית' + (en ? ' (' + en.name + ')' : ''), 'Hello, this is a test.', en, en ? en.lang : 'en-US', 1],
  ];
  for (const [label, text, voice, lang, pitch] of tries) {
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    await sleep(400);
    const res = await new Promise(done => {
      let started = false, kicked = false;
      const t = setTimeout(() => done(started ? '⏱ התחיל ולא סיים' : `✗ לא התחיל (${state()})`), 6000);
      setTimeout(() => { if (!started) kicked = unstick(); }, 700);
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang; if (voice) u.voice = voice; u.rate = 1; u.pitch = pitch;
        u.onstart = () => { started = true; };
        u.onend = () => { clearTimeout(t); done(started ? '✓ התחיל וסיים' + (kicked ? ' (אחרי שחרור התור)' : '') : '✗ הסתיים בלי להתחיל'); };
        u.onerror = e => { clearTimeout(t); done('✗ שגיאה: ' + (e.error || '?')); };
        utter = u; speechSynthesis.resume(); speechSynthesis.speak(u);
      } catch (e) { clearTimeout(t); done('✗ ' + e.message); }
    });
    report(`${label}: ${res}`);
  }
  report('ספרו לנו באילו מהניסיונות שמעתם קול.');
}
let sayId = 0, utter = null, lastCancel = 0, waitedVoices = false, speechDead = false;
// How to speak: 0 = Hebrew voice, raised pitch; 1 = Hebrew voice, normal pitch; 2 = no voice, only lang.
const savedMode = () => { try { return Math.min(2, +localStorage.getItem('ritmo-voice-mode') || 0); } catch (e) { return 0; } };
let voiceMode = savedMode();
function cancelSpeech() { if (speechSynthesis.speaking || speechSynthesis.pending) { lastCancel = Date.now(); speechSynthesis.cancel(); } }
// Chrome on Mac holds a new line in its own queue while the system synthesizer still reports "speaking"
// (it lingers after cancel(), or stays so after a blank utterance), and only frees it on resume from a
// pause. Nothing is playing then, so pause() + resume() lets the line through. Both run in one task, so
// speaking can't change in between and leave Chrome paused.
function unstick() { try { if (speechSynthesis.speaking && !speechSynthesis.paused) { speechSynthesis.pause(); speechSynthesis.resume(); return true; } } catch (e) {} return false; }
function voicesReady(ms) {
  waitedVoices = true;
  return new Promise(r => {
    const t = setTimeout(r, ms);
    try { speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); } catch (e) { r(); }
  });
}

// ---------- feedback ----------
let toastT;
export function toast(msg, ms = 2600) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, ms); }

const cvs = $('#confetti'), cg = cvs.getContext('2d'); let parts = [], craf = 0;
export function confetti(n = 120) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cvs.width = innerWidth * devicePixelRatio; cvs.height = innerHeight * devicePixelRatio; cg.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  const cols = ['#FF7324', '#2E66F5', '#FFC433', '#1FB57A', '#E5466B', '#9B6BFF'];
  for (let i = 0; i < n; i++) parts.push({ x: innerWidth / 2 + (Math.random() - .5) * innerWidth * .5, y: innerHeight * .3, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, r: Math.random() * 7 + 5, c: cols[i % cols.length], a: Math.random() * 6, va: (Math.random() - .5) * .3, life: 150 });
  if (!craf) loop();
}
function loop() {
  cg.clearRect(0, 0, innerWidth, innerHeight);
  parts.forEach(p => { p.vy += .33; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.a += p.va; p.life--; cg.save(); cg.translate(p.x, p.y); cg.rotate(p.a); cg.fillStyle = p.c; cg.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); cg.restore(); });
  parts = parts.filter(p => p.life > 0 && p.y < innerHeight + 30);
  craf = parts.length ? requestAnimationFrame(loop) : 0;
  if (!craf) cg.clearRect(0, 0, innerWidth, innerHeight);
}

export function confirmBox(text, yes = 'כן', no = 'ביטול') {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'overlay';
    o.innerHTML = `<div class="card" role="dialog" aria-modal="true"><p style="font-size:18px">${esc(text)}</p><div class="row" style="justify-content:flex-start"><button class="btn danger" data-a="1">${esc(yes)}</button><button class="btn" data-a="0">${esc(no)}</button></div></div>`;
    o.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { o.remove(); res(b.dataset.a === '1'); } });
    document.body.appendChild(o); o.querySelector('[data-a="0"]').focus();
  });
}

// A tap that lands while the coach is still talking is remembered, and cuts the speech.
document.addEventListener('click', e => {
  // Safari needs something spoken inside the tap; Chrome only needs the tap, and on Mac a blank line wedges its speech.
  if (speechLocked) { speechLocked = false; if (lastLine) say(lastLine); else if (!/Chrome\//.test(navigator.userAgent)) try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (err) {} }
  const b = e.target.closest('button'); if (b) { b.dataset.pressed = '1'; if (b.id === 'play' || b.id === 'next' || b.id === 'go') stopSpeaking(); } }, true);

// ---------- wake lock ----------
let wake = null;
export async function keepAwake(on) {
  try { if (on && 'wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } else if (!on && wake) { await wake.release(); wake = null; } } catch (e) { wake = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && wake === null && document.body.dataset.awake === '1') keepAwake(true); });

export function starsHTML(n, max = 3) { return `<span class="stars">${Array.from({ length: max }, (_, i) => `<span class="${i < n ? 'on' : ''}">★</span>`).join('')}</span>`; }
export function stickHTML(p) { let out = '', acc = false; for (const c of p) { if (c === '>') { acc = true; continue; } out += acc ? `<u style="text-decoration:none;font-weight:700">›${c}</u>` : c; acc = false; } return out; }
