// Mały serwer bez zależności: serwuje aplikację i pośredniczy w pobieraniu cen z poe.ninja.
// poe.ninja prosi, żeby aplikacje nie odpytywały go bezpośrednio z przeglądarki i szanowały cache -
// dlatego ceny pobieramy tutaj i trzymamy 15 minut (bazy przedmiotów: 60 minut).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const CACHE = path.join(ROOT, '.cache');
const PORT = Number(process.env.PORT) || 3000;
const NINJA = 'https://poe.ninja/poe1/api/economy';
// poe.ninja prosi o opisowy User-Agent z kontaktem. Ustaw zmienną CONTACT, np. CONTACT="github.com/twoj-login"
const UA = `poe-craft-guide/0.1 (osobiste narzedzie lokalne${process.env.CONTACT ? '; kontakt: ' + process.env.CONTACT : ''})`;
const EXCHANGE_TYPES = ['Currency', 'Fossil', 'Resonator', 'Essence'];
const TTL = 15 * 60e3, TTL_BASES = 60 * 60e3;

const mem = new Map(); // klucz -> { at, data }
async function ninja(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`poe.ninja odpowiedział ${r.status} dla ${url}`);
  return r.json();
}
async function cached(key, ttl, load) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit;
  const file = path.join(CACHE, key.replace(/[^\w.-]+/g, '_') + '.json');
  try {
    const entry = { at: Date.now(), data: await load() };
    mem.set(key, entry);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(entry));
    return entry;
  } catch (e) {
    // brak sieci albo poe.ninja zmienił API: oddaj ostatnie zapisane ceny, ale oznacz je jako stare
    if (hit) return { ...hit, stale: String(e.message) };
    if (fs.existsSync(file)) return { ...JSON.parse(fs.readFileSync(file, 'utf8')), stale: String(e.message) };
    throw e;
  }
}

async function loadExchange(league) {
  const ex = {}, src = {};
  let divine = null;
  for (const type of EXCHANGE_TYPES) {
    const d = await ninja(`${NINJA}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`);
    if (d.core?.primary && d.core.primary !== 'chaos') throw new Error('poe.ninja zmienił walutę bazową na ' + d.core.primary);
    for (const l of d.lines || []) if (typeof l.primaryValue === 'number') { ex[l.id] = l.primaryValue; src[l.id] = type; }
    if (d.core?.rates?.divine) divine = 1 / d.core.rates.divine;
  }
  ex.chaos = 1;
  // bestie do beastcraftingu (np. aspekty) nie są w Currency Exchange - ceny z listy "Beast"
  try {
    const d = await ninja(`${NINJA}/stash/current/item/overview?league=${encodeURIComponent(league)}&type=Beast`);
    const slug = n => n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    for (const l of d.lines || []) if (l.name && typeof l.chaosValue === 'number' && ex[slug(l.name)] == null) { ex[slug(l.name)] = l.chaosValue; src[slug(l.name)] = 'Beast'; }
  } catch {}
  return { ex, src, divine: ex.divine || divine };
}
async function loadBases(league) {
  const d = await ninja(`${NINJA}/stash/current/item/overview?league=${encodeURIComponent(league)}&type=BaseType`);
  const out = {};
  for (const l of d.lines || []) {
    if (!l.name || typeof l.chaosValue !== 'number') continue;
    (out[l.name] ||= []).push([l.levelRequired || 0, l.variant || '', Math.round(l.chaosValue * 10) / 10, l.listingCount || l.count || 0]);
  }
  return out;
}

// ---------- aktualizacja z GitHuba ----------
const git = (...args) => new Promise((res, rej) => execFile('git', args, { cwd: ROOT, timeout: 90000 },
  (e, out, err) => (e ? rej(new Error((err || e.message).trim().split('\n').pop())) : res(out.trim()))));
const isRepo = () => fs.existsSync(path.join(ROOT, '.git'));
async function version() {
  if (!isRepo()) return { repo: false };
  const [commit, date] = (await git('log', '-1', '--format=%h|%cd', '--date=format:%Y-%m-%d %H:%M')).split('|');
  return { repo: true, commit, date };
}
async function updateCheck() {
  if (!isRepo()) return { repo: false };
  await git('fetch', '--quiet', 'origin');
  const behind = +(await git('rev-list', '--count', 'HEAD..@{u}'));
  const changes = behind ? (await git('log', '--format=%s', 'HEAD..@{u}')).split('\n').slice(0, 10) : [];
  return { ...(await version()), behind, changes };
}
async function updateApply() {
  if (!isRepo()) return { repo: false };
  const before = await git('rev-parse', 'HEAD');
  await git('pull', '--ff-only', '--quiet');
  const after = await git('rev-parse', 'HEAD');
  const files = before === after ? [] : (await git('diff', '--name-only', before, after)).split('\n');
  // zmiana w serwerze wymaga jego restartu: start.bat uruchamia go ponownie po kodzie wyjścia 42
  const restart = files.includes('server.js');
  if (restart) setTimeout(() => process.exit(42), 400);
  return { ...(await version()), updated: before !== after, restart };
}

// ---------- PoE2: ceny z poe.ninja, przeliczone na Exalted Orb ----------
const NINJA2 = 'https://poe.ninja/poe2/api/economy';
const EXCHANGE2 = ['Currency', 'Essences', 'Ritual', 'Abyss', 'Breach', 'Delirium', 'Runes', 'SoulCores', 'Idols', 'Verisium', 'Expedition'];
async function loadExchange2(league) {
  const ex = {}, names = {}, src = {};
  let factor = null, primary = null;
  for (const type of EXCHANGE2) {
    let d;
    try { d = await ninja(`${NINJA2}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`); }
    catch (e) { if (type === 'Currency') throw e; continue; } // brak jednej kategorii nie blokuje reszty
    if (type === 'Currency') {
      primary = d.core?.primary || null;
      const exLine = (d.lines || []).find(l => l.id === 'exalted');
      // ceny są w walucie bazowej poe.ninja; przeliczamy na Exalted Orb
      factor = primary === 'exalted' ? 1 : exLine?.primaryValue ? 1 / exLine.primaryValue : d.core?.rates?.exalted || null;
      if (!factor) throw new Error('Nie umiem przeliczyć cen poe.ninja na Exalted Orb (waluta bazowa: ' + primary + ')');
      if (primary) { ex[primary] = factor; src[primary] = type; }
    }
    const label = {};
    for (const it of [...(d.core?.items || []), ...(d.items || [])]) if (it && it.id) label[it.id] = it.name || it.text || null;
    for (const l of d.lines || []) {
      if (typeof l.primaryValue !== 'number') continue;
      ex[l.id] = l.primaryValue * factor; src[l.id] = type;
      if (label[l.id]) names[label[l.id].toLowerCase()] = l.id;
    }
  }
  ex.exalted = 1;
  return { ex, names, src, divine: ex.divine || null, primary };
}

const api = {
  '/api/leagues2': async () => (await cached('leagues2', 60 * 60e3, () => ninja(`${NINJA2}/leagues`))).data,
  '/api/prices2': async q => {
    const league = q.get('league');
    if (!league) throw new Error('Brak parametru league');
    const errors = [];
    let exch = null;
    try { exch = await cached('exchange2-' + league, TTL, () => loadExchange2(league)); } catch (e) { errors.push(String(e.message)); }
    if (exch?.stale) errors.push('Pokazuję ostatnie zapisane ceny (poe.ninja niedostępny): ' + exch.stale);
    return { league, fetchedAt: exch?.at || null, ...(exch?.data || { ex: {}, names: {}, src: {}, divine: null }), errors };
  },
  '/api/version': version,
  '/api/update/check': updateCheck,
  '/api/update': async (q, req) => { if (req.method !== 'POST') throw new Error('Użyj POST'); return updateApply(); },
  '/api/leagues': async () => (await cached('leagues', 60 * 60e3, () => ninja(`${NINJA}/leagues`))).data,
  '/api/prices': async q => {
    const league = q.get('league');
    if (!league) throw new Error('Brak parametru league');
    const errors = [];
    let exch = null, bases = null;
    try { exch = await cached('exchange-' + league, TTL, () => loadExchange(league)); } catch (e) { errors.push(String(e.message)); }
    try { bases = await cached('bases-' + league, TTL_BASES, () => loadBases(league)); } catch (e) { errors.push(String(e.message)); }
    for (const c of [exch, bases]) if (c?.stale) errors.push('Pokazuję ostatnie zapisane ceny (poe.ninja niedostępny): ' + c.stale);
    return { league, fetchedAt: exch?.at || null, ...(exch?.data || { ex: {}, src: {}, divine: null }), bases: bases?.data || {}, errors };
  },
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (api[url.pathname]) {
      const body = JSON.stringify(await api[url.pathname](url.searchParams, req));
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      return res.end(body);
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Nie znaleziono'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(502, { 'Content-Type': MIME['.json'] });
    res.end(JSON.stringify({ error: String(e.message) }));
  }
}).listen(PORT, () => console.log(`PoE Craft Guide działa: http://localhost:${PORT}`));
