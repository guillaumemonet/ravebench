// Lanceur des tests de Ravebench (aucune dépendance) : `npm test` ou `node tests/run.js [filtre…]`.
// Pour chaque test (tests/specs/*.test.js) : sert l'application, ouvre Firefox sans fenêtre sur une page de test
// générée en mémoire (l'application + un accès à ses variables internes + le test), attend le résultat, ferme Firefox.
// Variables : FIREFOX = chemin de Firefox ; TEST_TIMEOUT = délai par test en secondes (180 par défaut) ; TEST_JOBS = tests en parallèle (2) ;
// TEST_FREEZE = secondes sans nouvelles de la page avant de l’abandonner (60) ; TEST_START_FREEZE = secondes de démarrage de
// l'application avant de relancer le navigateur (20) ; TEST_SHARD = « i/n » : seulement le i-ème groupe de n (CI en parallèle).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS = path.join(ROOT, 'tests', 'specs');
const TIMEOUT = (+process.env.TEST_TIMEOUT || 180) * 1000;
const JOBS = Math.max(1, +process.env.TEST_JOBS || 2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.flac': 'audio/flac', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.png': 'image/png', '.svg': 'image/svg+xml', '.ravebench': 'application/json', '.gabber': 'application/json', '.apckit': 'application/json' };

function firefoxPath() {
  if (process.env.FIREFOX) return process.env.FIREFOX;
  const candidates = process.platform === 'win32'
    ? ['C:\\Program Files\\Mozilla Firefox\\firefox.exe', 'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe']
    : process.platform === 'darwin' ? ['/Applications/Firefox.app/Contents/MacOS/firefox'] : ['/usr/bin/firefox', '/usr/local/bin/firefox', '/snap/bin/firefox'];
  return candidates.find(p => fs.existsSync(p)) ?? 'firefox';
}

// TEST_BROWSER=chrome ou edge : les tests dans Chrome / Edge (sans tête) au lieu de Firefox. CHROME : chemin du navigateur.
const BROWSER = (process.env.TEST_BROWSER || 'firefox').toLowerCase();
function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const win = BROWSER === 'edge'
    ? ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe']
    : ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];
  const candidates = process.platform === 'win32' ? win
    : process.platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  return candidates.find(p => fs.existsSync(p)) ?? 'chrome';
}
const browserPath = () => (BROWSER === 'firefox' ? firefoxPath() : chromePath());

// Application de test : main.js + window.__app, qui lit n'importe quelle variable de main.js (eval direct, à la demande),
// de l'un des modules de js/app/ (leurs déclarations sont toutes exportées), ou un export des moteurs (js/*.js).
// `A.store` = js/storage.js ; `A.synthKick` = renderKick de js/kickdesign.js (A.renderKick = celui de la fenêtre).
const mainSource = () => {
  const list = dir => fs.readdirSync(path.join(ROOT, 'js', dir)).filter(f => f.endsWith('.js') && !f.startsWith('__') && !/-(worklet|worker).js$/.test(f)).sort();
  const mods = [...list('app').map(f => `./app/${f}`), ...list('').filter(f => f !== 'main.js').map(f => `./${f}`)];
  return fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8')
    + '\n// --- tests ---\n'
    + mods.map((f, i) => `import * as __m${i} from '${f}';\n`).join('')
    + `const __mods = [${mods.map((_, i) => `__m${i}`).join(', ')}];\n`
    + `const __alias = { store: __m${mods.indexOf('./storage.js')}, synthKick: __m${mods.indexOf('./kickdesign.js')}.renderKick };\n`
    + "window.__app = new Proxy({}, { get: (_, k) => { if (typeof k !== 'string' || !/^[A-Za-z_$][\\w$]*$/.test(k)) return undefined;"
    + ' if (k in __alias) return __alias[k]; for (const m of __mods) if (k in m) return m[k]; try { return eval(k); } catch { return undefined; } } });\n';
};
// Tests muets (TEST_SOUND=1 pour entendre) : tout ce qui part vers la carte son d'un contexte en temps réel passe par
// un gain à zéro, branché avant le code de l'application. Le graphe tourne comme d'habitude (les mesures et les
// analyseurs, placés avant la sortie, voient le vrai son) ; les rendus hors ligne ne sont pas touchés.
const MUTE = `<script>(() => {
  const connect = AudioNode.prototype.connect, mutes = new WeakMap();
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && dest.context instanceof AudioContext) {
      let g = mutes.get(dest.context);
      if (!g) { g = dest.context.createGain(); g.gain.value = 0; connect.call(g, dest); mutes.set(dest.context, g); }
      dest = g;
    }
    return connect.call(this, dest, ...rest);
  };
})();</script>`;
const testPage = spec => {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  if (!process.env.TEST_SOUND) html = html.replace('<head>', `<head>${MUTE}`);
  // Sans la CSP de index.html : la page de test ajoute ses propres scripts (harnais, accès aux modules par eval).
  const out = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/, '').replace(/<script type="module" src="js\/main\.js\?v=\d+"><\/script>/,
    `<script type="module" src="js/__test_main.js"></script><script type="module">import run from '/tests/harness.js'; run(${JSON.stringify(spec)});</script>`);
  if (out === html) throw new Error('index.html : balise de main.js introuvable');
  return out;
};

// Pages de test demandées par le navigateur : un Firefox qui n'a rien demandé au bout de START_TIMEOUT est relancé (sur
// GitHub, il arrive qu'il reste bloqué au démarrage, sans jamais ouvrir la page).
const opened = new Set();
const progress = new Map();   // dernière étape signalée par la page (/__step) : où un test bloqué s'est arrêté
const START_TIMEOUT = (+process.env.TEST_START_TIMEOUT || 60) * 1000;
const START_TRIES = 3;
// Page figée : la page signale son étape toutes les 10 s ; sans nouvelles depuis FREEZE, elle est abandonnée tout de suite
// (au lieu d'attendre TEST_TIMEOUT) et le test est refait seul à la fin. TEST_FREEZE en secondes (60 par défaut).
const beatAt = new Map();
const FREEZE = (+process.env.TEST_FREEZE || 60) * 1000;
// Démarrage bloqué : l'application démarre en 2 ou 3 s ; sur GitHub, il arrive (environ une page sur vingt) qu'elle reste
// figée au clic sur Démarrer. Au-delà de START_FREEZE, le navigateur est relancé tout de suite (comme une page jamais
// ouverte), au lieu d'attendre FREEZE puis de rejouer le test à la fin.
const startAt = new Map();
// Un démarrage d'application à la fois : la page demande la main (/__go) avant de cliquer Démarrer et la rend quand
// l'application a démarré (/__started), ou au plus tard au bout de START_FREEZE (page figée, fermée, relancée).
let goHolder = null, goTimer = null;
const goQueue = [];
function goNext() {
  clearTimeout(goTimer);
  goHolder = null;
  const next = goQueue.shift();
  if (!next) return;
  goHolder = next.spec;
  goTimer = setTimeout(goNext, START_FREEZE);
  next.res.end('go');
}
function goRelease(spec) {
  const i = goQueue.findIndex(w => w.spec === spec);
  if (i >= 0) goQueue.splice(i, 1)[0].res.end('go');
  if (goHolder === spec) goNext();
}
const START_FREEZE = (+process.env.TEST_START_FREEZE || 20) * 1000;

// Serveur : fichiers du dépôt + pages générées + réception des résultats.
function serve(results) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/__step') {
      let body = '';
      req.on('data', c => { body += c; });
      req.on('end', () => {
        const spec = url.searchParams.get('spec');
        progress.set(spec, body.slice(0, 200));
        beatAt.set(spec, Date.now());
        if (!body.startsWith('démarrage de l’application')) startAt.delete(spec);
        else if (!startAt.has(spec)) startAt.set(spec, Date.now());
        res.end('ok');
      });
      return;
    }
    if (url.pathname === '/__go') {
      goQueue.push({ spec: url.searchParams.get('spec'), res });
      if (goHolder === null) goNext();
      return;
    }
    if (url.pathname === '/__started') { goRelease(url.searchParams.get('spec')); res.end('ok'); return; }
    if (req.method === 'POST' && url.pathname === '/__result') {
      let body = '';
      req.on('data', c => { body += c; });
      req.on('end', () => { results(JSON.parse(body)); res.end('ok'); });
      return;
    }
    const send = (code, type, data) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(data); };
    if (url.pathname === '/__test.html') { opened.add(url.searchParams.get('spec')); return send(200, 'text/html', testPage(url.searchParams.get('spec'))); }
    if (url.pathname === '/js/__test_main.js') return send(200, 'text/javascript', mainSource());
    const file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(404, 'text/plain', 'not found');
    send(200, MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', fs.readFileSync(file));
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

function killTree(child) {
  try {
    if (process.platform === 'win32') execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL');
  } catch { /* déjà fermé */ }
}

async function runSpec(spec, port, waiters) {
  const started = Date.now();
  for (let k = 1; ; k++) {
    const r = await launchSpec(spec, port, waiters, k < START_TRIES);
    if (!r.noStart) return { ...r, secs: ((Date.now() - started) / 1000).toFixed(1), starts: k };
    console.log(`    … ${spec.replace('.test.js', '')} : ${r.frozen ? `application figée au démarrage (${START_FREEZE / 1000} s)` : `le navigateur n'a pas ouvert la page en ${START_TIMEOUT / 1000} s`}, relance (${k})`);
  }
}

// Un essai : `watch` = abandonner si la page n'est pas demandée à temps (-> { noStart: true }).
async function launchSpec(spec, port, waiters, watch) {
  opened.delete(spec);
  progress.delete(spec);
  beatAt.delete(spec);
  startAt.delete(spec);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gk-test-'));
  fs.writeFileSync(path.join(profile, 'user.js'), [
    'user_pref("media.autoplay.default", 0);', 'user_pref("media.autoplay.blocking_policy", 0);', 'user_pref("intl.accept_languages", "fr-FR, fr");',
    'user_pref("browser.shell.checkDefaultBrowser", false);', 'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("media.navigator.streams.fake", true);', 'user_pref("media.navigator.permission.disabled", true);',   // micro simulé (entrée audio)
  ].join('\n'));
  const timers = [];
  const result = new Promise(resolve => {
    waiters.set(spec, resolve);
    timers.push(setTimeout(() => resolve({ spec, ok: false, checks: [], error: `délai dépassé (${TIMEOUT / 1000} s, ${opened.has(spec) ? 'page ouverte' : 'page jamais demandée'}${progress.get(spec) ? `, dernière étape : ${progress.get(spec)}` : ''})` }), TIMEOUT));
    if (watch) timers.push(setTimeout(() => { if (!opened.has(spec)) resolve({ spec, noStart: true }); }, START_TIMEOUT));
    const t0 = Date.now();
    timers.push(setInterval(() => {
      if (watch && startAt.has(spec) && Date.now() - startAt.get(spec) > START_FREEZE) resolve({ spec, noStart: true, frozen: true });
      const last = beatAt.get(spec) ?? (opened.has(spec) ? t0 : null);
      if (last !== null && Date.now() - last > FREEZE) {
        resolve({ spec, ok: false, checks: [], error: `page figée (plus de nouvelles depuis ${FREEZE / 1000} s, au bout de ${((Date.now() - t0) / 1000).toFixed(0)} s${progress.get(spec) ? `, dernière étape : ${progress.get(spec)}` : ''})` });
      }
    }, 2000));
  });
  const url = `http://127.0.0.1:${port}/__test.html?spec=${encodeURIComponent(spec)}`;
  const args = BROWSER === 'firefox' ? ['-headless', '-no-remote', '-profile', profile, '--width', '1600', '--height', '1000', url]
    : ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=fr-FR', '--window-size=1600,1000', url];
  const child = spawn(browserPath(), args, { stdio: 'ignore', detached: process.platform !== 'win32' });
  const r = await result;
  for (const id of timers) { clearTimeout(id); clearInterval(id); }
  waiters.delete(spec);
  goRelease(spec);   // page fermée : la main passe au suivant
  killTree(child);
  await new Promise(res => setTimeout(res, 500));
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Firefox garde parfois un fichier ouvert un instant */ }
  return r;
}

// TEST_SHARD=i/n : un test sur n, à partir du i-ème (ordre alphabétique : les tests lents d'une même famille sont répartis).
function shardOf(_, k) {
  const m = /^(\d+)\/(\d+)$/.exec(process.env.TEST_SHARD ?? '');
  return !m || k % +m[2] === +m[1] - 1;
}

async function main() {
  const filters = process.argv.slice(2);
  const specs = fs.readdirSync(SPECS).filter(f => f.endsWith('.test.js')).sort()
    .filter(f => !filters.length || filters.some(x => f.includes(x)))
    .filter(shardOf);
  if (!specs.length) { console.log('Aucun test.'); return; }
  const waiters = new Map();
  const server = await serve(r => waiters.get(r.spec)?.(r));
  const port = server.address().port;
  console.log(`${specs.length} test(s), ${BROWSER === 'firefox' ? 'Firefox' : BROWSER} : ${browserPath()}\n`);
  const queue = [...specs];
  const results = [];
  await Promise.all(Array.from({ length: Math.min(JOBS, specs.length) }, async () => {
    while (queue.length) {
      const spec = queue.shift();
      const r = await runSpec(spec, port, waiters);
      results.push(r);
      const failed = r.checks.filter(c => !c.ok);
      console.log(`${r.ok ? '✓' : '✗'} ${spec.replace('.test.js', '')}  (${r.checks.length} vérif., ${r.secs} s)`);
      for (const c of failed) console.log(`    ✗ ${c.msg}${c.detail ? ` — ${c.detail}` : ''}`);
      if (r.error) console.log(`    ! ${r.error}`);
    }
  }));
  // Tests restés sans aucune vérification (délai dépassé, ou page figée : ouverte mais bloquée avant le test, ce qui arrive
  // sur GitHub au démarrage de l'application) : un second essai, seul (sans l'autre navigateur en parallèle). Un test qui
  // échoue à une vérification n'est pas rejoué.
  for (const r of results.filter(x => !x.ok && !x.checks.length && /délai|figée/.test(x.error ?? ''))) {
    const again = await runSpec(r.spec, port, waiters);
    console.log(`${again.ok ? '✓' : '✗'} ${r.spec.replace('.test.js', '')}  (second essai : ${again.checks.length} vérif., ${again.secs} s)`);
    for (const c of again.checks.filter(c => !c.ok)) console.log(`    ✗ ${c.msg}${c.detail ? ` — ${c.detail}` : ''}`);
    if (again.error) console.log(`    ! ${again.error}`);
    results[results.indexOf(r)] = again;
  }
  server.close();
  const bad = results.filter(r => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} test(s) réussi(s)`);
  process.exit(bad.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
