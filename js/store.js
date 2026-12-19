// Local persistence: profiles, progress, calibration, history.
import { SKILLS, UNITS } from './curriculum.js';
import { audio } from './audio.js';

const KEY = 'ritmo-coach-v1';
let db = null;

function blankProfile(name, avatar) {
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name, avatar, createdAt: Date.now(),
    settings: { surface: 'pad', headphones: false, sessionMin: 10, voice: true, voiceRate: 1, volume: 0.9 },
    calib: {},
    skillIdx: 0, skills: {},
    xp: 0, streak: 0, lastSessionDay: '', days: {},
    sessions: [], rounds: [], weakTally: {}, beats: {}, limbs: {}, recorder: {},
    onboarded: false,
  };
}

export function load() {
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db || !db.profiles) db = { version: 1, active: null, profiles: {} };
  return db;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
export function all() { return Object.values(db.profiles).sort((a, b) => a.createdAt - b.createdAt); }
export function active() { return db.active ? db.profiles[db.active] : null; }
export function setActive(id) { db.active = id; save(); }
export function create(name, avatar) { const p = blankProfile(name, avatar); db.profiles[p.id] = p; db.active = p.id; save(); return p; }
export function remove(id) { delete db.profiles[id]; if (db.active === id) db.active = null; save(); }
export function resetProgress(p) {
  const keep = { id: p.id, name: p.name, avatar: p.avatar, createdAt: p.createdAt, settings: p.settings, calib: p.calib, onboarded: true };
  Object.assign(p, blankProfile(p.name, p.avatar), keep); save();
}
export function exportAll() { return JSON.stringify(db, null, 1); }
export function importAll(text) {
  const d = JSON.parse(text);
  if (!d || !d.profiles) throw new Error('bad');
  if (!d.parentPass && db.parentPass) d.parentPass = db.parentPass;
  if (!d.kitSide && db.kitSide) d.kitSide = db.kitSide;
  db = d; save();
}

// Parents' area password: one per device, stored as a salted SHA-256 hash.
async function hashPass(pw, salt) {
  const data = new TextEncoder().encode(salt + ':' + pw);
  if (globalThis.crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
  let h = 0x811c9dc5; for (const b of data) h = Math.imul(h ^ b, 0x01000193) >>> 0; return 'f' + h.toString(16);
}
// The electronic kit stays set up one way ('right' | 'left'); each drummer is right- or left-handed on their own.
export const kitSide = () => db.kitSide || null;
export function setKitSide(v) { db.kitSide = v; save(); }
const onKit = p => p.settings.surface === 'kit';
// what to flip on screen: hands follow the drummer; feet and sides follow the kit (on a pad, the drummer)
export function mirrorOf(p) {
  if (!p) return { hands: false, feet: false };
  const hands = !!p.settings.lefty, feet = onKit(p) && db.kitSide ? db.kitSide === 'left' : hands;
  return { hands, feet };
}
// a right-handed drummer on a left-handed kit (or the other way): the bass drum is on the weaker foot
export const weakBass = p => !!p && onKit(p) && !!db.kitSide && (db.kitSide === 'left') !== !!p.settings.lefty;
// in the drum coach on a kit, which hand ('R' = lead) plays the tom: the hand on the tom's side of the kit
export function tomHand(p) { const tomOnRight = (db.kitSide || (p.settings.lefty ? 'left' : 'right')) === 'right'; return tomOnRight !== !!p.settings.lefty ? 'R' : 'L'; }
export function hasParentPass() { return !!db.parentPass; }
export async function setParentPass(pw) { const salt = Math.random().toString(36).slice(2, 10); db.parentPass = { salt, hash: await hashPass(pw, salt) }; save(); }
export async function checkParentPass(pw) { return !!db.parentPass && await hashPass(pw, db.parentPass.salt) === db.parentPass.hash; }

export function skillState(p, id) {
  if (!p.skills[id]) p.skills[id] = { bpm: null, best: 0, rounds: 0, lastTs: 0, mastered: false, masteredTs: 0, tests: [], recent: [], strength: 0 };
  return p.skills[id];
}
export function currentSkill(p) { return SKILLS[Math.min(p.skillIdx, SKILLS.length - 1)]; }
export function allDone(p) { return p.skillIdx >= SKILLS.length; }
export function beltIndex(p) {
  let b = 0;
  UNITS.forEach(u => { const list = SKILLS.filter(s => s.unit === u.id); if (list.every(s => skillState(p, s.id).mastered)) b = Math.max(b, u.belt); });
  return b;
}
export function dayKey(d = new Date()) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function yesterdayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
export function calib(p) {
  // an electronic kit needs no calibration: every hit arrives as a precise, labelled MIDI note
  if (p.settings.surface === 'kit') return { threshold: 0.02, noise: 0, hitLevel: 0.5, latency: audio.kitLatency(), bleed: 0, method: 'midi', ts: 0 };
  return p.calib[p.settings.surface] || null;
}
export function addRound(p, r) { p.rounds.push(r); if (p.rounds.length > 400) p.rounds.splice(0, p.rounds.length - 400); }
export function tallyWeak(p, list) {
  Object.keys(p.weakTally).forEach(k => p.weakTally[k] *= 0.85);
  list.forEach(k => p.weakTally[k] = (p.weakTally[k] || 0) + 1);
}
export function finishSession(p, s) {
  const today = dayKey();
  if (p.lastSessionDay !== today) {
    p.streak = p.lastSessionDay === yesterdayKey() ? p.streak + 1 : 1;
    p.lastSessionDay = today;
  }
  p.sessions.push(s); if (p.sessions.length > 200) p.sessions.shift();
  save();
}
export function addPracticeTime(p, sec) { const k = dayKey(); p.days[k] = (p.days[k] || 0) + sec; }
export function streakAlive(p) { return p.lastSessionDay === dayKey() || p.lastSessionDay === yesterdayKey() ? p.streak : 0; }
