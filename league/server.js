import express from 'express';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DIVISIONS, FIGHTERS, byId } from './roster.js';

const app = express();
app.use(express.json({ limit: '12mb' }));
const PHOTOS = new URL('./public/fighters/', import.meta.url).pathname;
mkdirSync(PHOTOS, { recursive: true });

const DATA = new URL('./data.json', import.meta.url);
const PORT = process.env.PORT || 3100;
const ADMIN_PASS = process.env.SASFC_ADMIN_PASSWORD || 'apelsin92';

/* ---------- состояние ---------- */
const blank = () => ({
  owners: {}, // fighterId -> { nick, tg, since }
  requests: [], // {id, fighterId, nick, tg, ts}
  applications: [], // {id, nick, tg, answers, ts}
  ranks: {}, // fighterId -> { w, l, d }
  // доска рейтингов, которую владелец заполняет вручную
  board: {}, // div -> { pos: { 1..15: fighterId }, nr: [fighterId...] }
  p4p: { pos: {}, nr: [] }, // сводный рейтинг вне весов
  ranksDirty: false,
  log: [], // {ts, text}
});
let state = blank();
if (existsSync(DATA)) {
  try {
    state = { ...blank(), ...JSON.parse(readFileSync(DATA, 'utf8')) };
  } catch {
    state = blank();
  }
}
const save = () => writeFileSync(DATA, JSON.stringify(state, null, 1));
const note = (text) => {
  state.log.unshift({ ts: Date.now(), text });
  state.log = state.log.slice(0, 300);
};

const tokens = new Set();
const auth = (req, res, next) => {
  const t = req.headers['x-admin-token'];
  if (!t || !tokens.has(t)) return res.status(401).json({ error: 'нужен вход в админку' });
  next();
};

/* ---------- публичное API ---------- */
// photoSet/photoName объявляем до использования в обработчиках
function photoName(id) { return `${id}.jpg`; }
function photoSet() {
  return new Set(readdirSync(PHOTOS).filter((n) => /\.(jpg|jpeg|png|webp)$/i.test(n)));
}

app.get('/api/site', (req, res) => {
  const total = FIGHTERS.length;
  const busy = Object.keys(state.owners).length;
  res.json({
    league: 'SASFC',
    full: 'Sasnytg Absolute Fighting Championship',
    owner: '@sasnytg',
    season: 1,
    stats: { total, busy, free: total - busy },
    divisions: DIVISIONS.map((d) => ({
      ...d,
      fighters: FIGHTERS.filter((f) => f.div === d.id).map((f) => ({
        id: f.id,
        name: f.name,
        photo: photoSet().has(photoName(f.id)),
        owner: state.owners[f.id] || null,
      })),
    })),
  });
});

// заявка «я беру этого бойца» + проверка занятости
app.post('/api/pick', (req, res) => {
  const { fighterId, nick, tg } = req.body || {};
  const f = byId(fighterId);
  if (!f) return res.status(400).json({ error: 'бойца нет в ростере' });
  if (state.owners[fighterId]) return res.status(409).json({ error: 'боец уже занят' });
  const n = String(nick || '').trim();
  const t = String(tg || '').trim().replace(/^@?/, '@');
  if (n.length < 2) return res.status(400).json({ error: 'укажи свой ник' });
  if (!/^@[\w\d_.]{3,}$/.test(t)) return res.status(400).json({ error: 'укажи телеграм в формате @nick' });
  const req_ = { id: randomUUID(), fighterId, fighterName: f.name, nick: n, tg: t, ts: Date.now() };
  state.requests.unshift(req_);
  note(`заявка на бойца: ${f.name} → ${n} (${t})`);
  save();
  res.json({ ok: true, request: req_ });
});

app.post('/api/application', (req, res) => {
  const { nick, tg, answers } = req.body || {};
  if (!nick || !tg || !answers) return res.status(400).json({ error: 'заполни заявку' });
  const a = { id: randomUUID(), nick: String(nick).trim(), tg: String(tg).trim(), answers, ts: Date.now() };
  state.applications.unshift(a);
  note(`заявка в помощники: ${a.nick} (${a.tg})`);
  save();
  res.json({ ok: true, id: a.id });
});

/* ---------- админка ---------- */
app.post('/api/admin/login', (req, res) => {
  if (String(req.body?.password || '') !== ADMIN_PASS)
    return res.status(403).json({ error: 'неверный пароль' });
  const t = randomUUID();
  tokens.add(t);
  res.json({ ok: true, token: t });
});

app.get('/api/admin/state', auth, (req, res) => {
  res.json({
    owners: state.owners,
    requests: state.requests.slice(0, 80),
    applications: state.applications.slice(0, 50),
    log: state.log.slice(0, 80),
    ranks: state.ranks,
    board: state.board,
    p4p: state.p4p,
    divisions: DIVISIONS.map((d) => ({
      ...d,
      fighters: FIGHTERS.filter((f) => f.div === d.id).map((f) => ({
        id: f.id,
        name: f.name,
        photo: photoSet().has(photoName(f.id)),
        owner: state.owners[f.id] || null,
      })),
    })),
  });
});

// назначить владельца
app.post('/api/admin/assign', auth, (req, res) => {
  const { fighterId, nick, tg } = req.body || {};
  const f = byId(fighterId);
  if (!f) return res.status(400).json({ error: 'бойца нет' });
  const n = String(nick || '').trim();
  if (n.length < 2) return res.status(400).json({ error: 'укажи ник владельца' });
  state.owners[fighterId] = {
    nick: n,
    tg: String(tg || '').trim() || null,
    since: Date.now(),
  };
  note(`занят: ${f.name} → ${n}`);
  save();
  res.json({ ok: true, owners: state.owners });
});

// освободить (ушёл из лиги)
app.post('/api/admin/release', auth, (req, res) => {
  const { fighterId } = req.body || {};
  const f = byId(fighterId);
  if (!f) return res.status(400).json({ error: 'бойца нет' });
  const o = state.owners[fighterId];
  delete state.owners[fighterId];
  note(`освобождён: ${f.name}${o ? ' (был ' + o.nick + ')' : ''}`);
  save();
  res.json({ ok: true, owners: state.owners });
});

// P4P: сохранить сводный рейтинг
app.post('/api/admin/ranks/p4p', auth, (req, res) => {
  const { pos, nr } = req.body || {};
  const clean = { pos: {}, nr: [] };
  for (let i = 1; i <= 15; i++) {
    const id = pos?.[i] || pos?.[String(i)] || null;
    if (id && byId(id)) clean.pos[i] = id;
  }
  for (const id of nr || []) if (id && byId(id)) clean.nr.push(id);
  state.p4p = clean;
  state.ranksUpdated = Date.now();
  note('рейтинги обновлены: P4P');
  save();
  res.json({ ok: true });
});

// доска рейтингов: сохранить расстановку по дивизиону
app.post('/api/admin/ranks/board', auth, (req, res) => {
  const { div, pos, nr, champion } = req.body || {};
  if (!DIVISIONS.some((d) => d.id === div)) return res.status(400).json({ error: 'нет такого дивизиона' });
  const clean = { pos: {}, nr: [], champion: champion || null };
  for (let i = 1; i <= 15; i++) {
    const id = pos?.[i] || pos?.[String(i)] || null;
    if (id && byId(id)) clean.pos[i] = id;
  }
  for (const id of nr || []) if (id && byId(id)) clean.nr.push(id);
  state.board[div] = clean;
  state.ranksUpdated = Date.now();
  note(`рейтинги обновлены: ${div}`);
  save();
  res.json({ ok: true });
});

// рейтинги в админке: кто в лиге и их рекорды
app.get('/api/admin/ranks', auth, (req, res) => {
  res.json({
    divisions: DIVISIONS.map((d) => ({
      id: d.id, name: d.name,
      members: FIGHTERS.filter((f) => f.div === d.id && state.owners[f.id]).map((f) => ({
        id: f.id, name: f.name, owner: state.owners[f.id], rec: rankRec(f.id),
      })),
    })),
    updated: state.ranksUpdated || null,
  });
});

app.post('/api/admin/ranks/set', auth, (req, res) => {
  const { fighterId, w, l, d } = req.body || {};
  if (!byId(fighterId)) return res.status(400).json({ error: 'бойца нет' });
  state.ranks[fighterId] = {
    w: Math.max(0, parseInt(w, 10) || 0),
    l: Math.max(0, parseInt(l, 10) || 0),
    d: Math.max(0, parseInt(d, 10) || 0),
  };
  state.ranksUpdated = Date.now();
  save();
  res.json({ ok: true });
});

app.post('/api/admin/request/done', auth, (req, res) => {
  state.requests = state.requests.filter((r) => r.id !== req.body?.id);
  save();
  res.json({ ok: true });
});

app.post('/api/admin/reset', auth, (req, res) => {
  if (req.body?.confirm !== 'RESET') return res.status(400).json({ error: 'нет подтверждения' });
  const keepApp = state.applications;
  state = blank();
  state.applications = keepApp;
  note('ростер сброшен');
  save();
  res.json({ ok: true });
});

/* ---------- рейтинги ---------- */
// Доска рейтингов: 15 пронумерованных мест + N/R. Заполняется вручную из админки.
// Пока владелец не поставил бойца — место пустое.
const rankRec = (id) => state.ranks[id] || { w: 0, l: 0, d: 0 };
const boardOf = (div) => state.board[div] || { pos: {}, nr: [] };

function divisionRanks(div) {
  const b = boardOf(div);
  const row = (id) =>
    id && byId(id)
      ? { id, name: byId(id).name, owner: state.owners[id] || null, rec: rankRec(id) }
      : null;

  const pos = [];
  for (let i = 1; i <= 15; i++) pos.push({ pos: i, fighter: row(b.pos?.[i]) });

  const nr = [];
  for (let i = 0; i < 4; i++) nr.push({ idx: i + 1, fighter: row(b.nr?.[i]) });

  const champId = b.champion && byId(b.champion) ? b.champion : null;

  return {
    champion: champId ? row(champId) : null,
    positions: pos,
    nr,
    filled: pos.filter((x) => x.fighter).length + nr.filter((x) => x.fighter).length,
  };
}

function p4pBoard() {
  const row = (id) =>
    id && byId(id)
      ? {
          id,
          name: byId(id).name,
          div: byId(id).div,
          divName: DIVISIONS.find((d) => d.id === byId(id).div)?.name || '',
          owner: state.owners[id] || null,
          rec: rankRec(id),
        }
      : null;
  const pos = [];
  for (let i = 1; i <= 15; i++) pos.push({ pos: i, fighter: row(state.p4p.pos?.[i]) });
  const nr = [];
  for (let i = 0; i < 4; i++) nr.push({ idx: i + 1, fighter: row(state.p4p.nr?.[i]) });
  return {
    positions: pos,
    nr,
    filled: pos.filter((x) => x.fighter).length + nr.filter((x) => x.fighter).length,
  };
}

app.get('/api/ranks', (req, res) => {
  res.json({
    updated: state.ranksUpdated || null,
    p4p: p4pBoard(),
    divisions: DIVISIONS.map((d) => ({ ...d, ...divisionRanks(d.id) })),
  });
});

/* ---------- фото бойцов ---------- */
app.post('/api/admin/photo', auth, (req, res) => {
  const { fighterId, dataUrl } = req.body || {};
  const f = byId(fighterId);
  if (!f) return res.status(400).json({ error: 'бойца нет' });
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/);
  if (!m) return res.status(400).json({ error: 'нужен файл изображения (jpg/png/webp)' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 6 * 1024 * 1024) return res.status(413).json({ error: 'файл больше 6 МБ' });
  writeFileSync(PHOTOS + photoName(fighterId), buf);
  note(`фото добавлено: ${f.name}`);
  save();
  res.json({ ok: true, url: `fighters/${photoName(fighterId)}?v=${Date.now()}` });
});

app.post('/api/admin/photo-delete', auth, (req, res) => {
  const { fighterId } = req.body || {};
  const p = PHOTOS + photoName(fighterId);
  try {
    unlinkSync(p);
  } catch {}
  save();
  res.json({ ok: true });
});

/* ---------- статика ---------- */
const PUB = new URL('./public/', import.meta.url).pathname;
app.use(express.static(PUB));
app.get('*', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(PUB + 'index.html');
});

app.listen(PORT, '0.0.0.0', () => console.log(`SASFC → http://0.0.0.0:${PORT}`));
