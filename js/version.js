// App version: the one number to bump on every release. build.mjs copies it into version.json and sw.js.
export const APP_VERSION = 16;

let lastCheck = 0;
// Asks the site which version is live. Resolves with the newer version number, or 0 when up to date
// or unknown (offline, or the single-file copy opened from disk).
export async function newerVersion() {
  lastCheck = Date.now();
  try {
    const r = await fetch(new URL('version.json', location.href), { cache: 'no-store' });
    const v = (await r.json()).version;
    return v > APP_VERSION ? v : 0;
  } catch (e) { return 0; }
}

export function showUpdateBar(v) {
  const bar = document.getElementById('updBar'); if (!bar) return;
  bar.querySelector('span').textContent = `יש גרסה חדשה (${v})`;
  bar.querySelector('button').onclick = () => location.reload();
  bar.hidden = false;
}

// Checks on start and whenever the app comes back to the screen (a home-screen app can stay open for days).
export function watchForUpdates() {
  const check = async () => { const v = await newerVersion(); if (v) showUpdateBar(v); };
  check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 60000) check(); });
}
