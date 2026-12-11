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
  fightResults: [], // история боёв для автоматической подсказки рейтинга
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

/* ---------- стартовый состав лиги ---------- */
// Занятые бойцы на момент открытия. Кладутся в N/R своего веса с рекордом 0-0.
// Дальше владелец двигает их по рейтингам вручную.
const SEED = {
  owners: {
    'feather-2': { nick: '@dudaev_7', tg: '@dudaev_7' },              // Макс Холлоуэй
    'light-1':   { nick: '@sasnytg', tg: '@sasnytg' },                // Конор Макгрегор
    'light-3':   { nick: '@PabloEscobar10', tg: '@PabloEscobar10' },  // Тони Фергюсон
    'light-8':   { nick: '@USMsq', tg: '@USMsq' },                    // Джастин Гэтжи
    'light-45':  { nick: '@liglo', tg: '@liglo' },                    // Дэн Хукер
    'welter-1':  { nick: '@PabloEscobar10', tg: '@PabloEscobar10' },  // Тайрон Вудли
    'welter-9':  { nick: '@dudaev_7', tg: '@dudaev_7' },              // Камару Усман
    'heavy-1':   { nick: '@sasnytg', tg: '@sasnytg' },                // Стипе Миочич
    'heavy-5':   { nick: '@sasnytg', tg: '@sasnytg' },                // Фрэнсис Нганну
  },
  // рекорды после SASFC 1
  recs: {
    'light-3':  { w: 1, l: 0, d: 0 },   // Фергюсон — сабмишен над Хукером
    'light-45': { w: 0, l: 1, d: 0 },   // Хукер
    'light-8':  { w: 1, l: 0, d: 0 },   // Гэтжи — раздельное решение над Конором
    'light-1':  { w: 0, l: 1, d: 0 },   // Макгрегор
    'welter-1': { w: 1, l: 0, d: 0 },   // Вудли — сабмишен над Усманом
    'welter-9': { w: 0, l: 1, d: 0 },   // Усман
    'heavy-1':  { w: 1, l: 0, d: 0 },   // Миочич — TKO над Нганну
    'heavy-5':  { w: 0, l: 1, d: 0 },   // Нганну
    'feather-2':{ w: 0, l: 0, d: 0 },   // Холлоуэй — без боя
  },
  // расстановка после SASFC 1
  pos: {
    light:  { 1: 'light-3', 2: 'light-8' },   // Фергюсон №1, Гэтжи №2
    welter: { 1: 'welter-1' },                // Вудли №1
    heavy:  { 1: 'heavy-1' },                 // Миочич №1
  },
  nr: {
    feather: ['feather-2'],
    light: ['light-1', 'light-45'],           // Макгрегор, Хукер
    welter: ['welter-9'],                     // Усман
    lheavy: [],
    heavy: ['heavy-5'],                       // Нганну
  },
};

function applySeed() {
  for (const [id, rec] of Object.entries(SEED.recs || {})) {
    if (!byId(id)) continue;
    if (!state.ranks[id]) state.ranks[id] = { ...rec };
  }
  for (const [id, owner] of Object.entries(SEED.owners)) {
    if (!byId(id)) continue;
    if (!state.owners[id]) state.owners[id] = { ...owner, since: Date.now() };
    if (!state.ranks[id]) state.ranks[id] = { w: 0, l: 0, d: 0 };
  }
  for (const [div, pos] of Object.entries(SEED.pos || {})) {
    const b = state.board[div] || (state.board[div] = { pos: {}, nr: [], champion: null });
    b.pos = b.pos || {};
    for (const [slot, id] of Object.entries(pos)) {
      if (!byId(id)) continue;
      if (Object.values(b.pos).includes(id)) continue;
      if (!b.pos[slot]) b.pos[slot] = id;
    }
    b.nr = (b.nr || []).filter((x) => !Object.values(b.pos).includes(x));
  }
  for (const [div, ids] of Object.entries(SEED.nr)) {
    const b = state.board[div] || (state.board[div] = { pos: {}, nr: [], champion: null });
    b.nr = b.nr || [];
    for (const id of ids) {
      if (!byId(id)) continue;
      const inPos = Object.values(b.pos || {}).includes(id);
      if (inPos || b.champion === id || b.nr.includes(id)) continue;
      const free = b.nr.findIndex((x) => !x);
      if (free >= 0) b.nr[free] = id;
      else if (b.nr.length < 4) b.nr.push(id);
    }
  }
  state.ranksUpdated = Date.now();
}

applySeed();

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
        country: f.country || null,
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
        country: f.country || null,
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

// подсказка по рейтингу после боя
app.post('/api/admin/ranks/suggest', auth, (req, res) => {
  const { winnerId, loserId, method, how } = req.body || {};
  const sug = suggestRanks({ winnerId, loserId, method, how });
  if (sug.error) return res.status(400).json({ error: sug.error });
  res.json(sug);
});

// применить подсказку: переставить победителя и проигравшего
app.post('/api/admin/ranks/apply', auth, (req, res) => {
  const { div, winnerId, loserId, newW, newL } = req.body || {};
  const board = state.board[div] || (state.board[div] = { pos: {}, nr: [], champion: null });

  const detach = (id) => {
    if (!id) return;
    for (let i = 1; i <= 15; i++) if (board.pos[i] === id) delete board.pos[i];
    board.nr = (board.nr || []).filter((x) => x !== id);
    if (board.champion === id) board.champion = null;
  };
  const place = (id, spot) => {
    if (!id || !spot) return;
    if (spot.where === 'champ') board.champion = id;
    else if (spot.where === 'pos') board.pos[spot.index] = id;
    else if (spot.where === 'nr') {
      const arr = board.nr || [];
      while (arr.length < (spot.index ?? arr.length)) arr.push(null);
      arr[spot.index ?? arr.length] = id;
      board.nr = arr.filter((x) => x !== undefined);
    }
  };

  // сначала освобождаем места, чтобы не было дублей
  detach(winnerId);
  detach(loserId);
  place(winnerId, newW);
  place(loserId, newL);

  dedupeChampion(board);
  state.ranksUpdated = Date.now();
  note(`рейтинг обновлён после боя: ${byId(winnerId)?.name} vs ${byId(loserId)?.name}`);
  save();
  res.json({ ok: true, board });
});

// уволить бойца (ушёл из лиги) — только это убирает его из рейтингов
app.post('/api/admin/fire', auth, (req, res) => {
  const { fighterId } = req.body || {};
  const f = byId(fighterId);
  if (!f) return res.status(400).json({ error: 'бойца нет' });
  delete state.owners[fighterId];
  const board = state.board[f.div];
  if (board) {
    for (let i = 1; i <= 15; i++) if (board.pos?.[i] === fighterId) delete board.pos[i];
    board.nr = (board.nr || []).filter((x) => x !== fighterId);
    if (board.champion === fighterId) board.champion = null;
  }
  state.p4p.pos = Object.fromEntries(
    Object.entries(state.p4p.pos || {}).filter(([, id]) => id !== fighterId)
  );
  state.p4p.nr = (state.p4p.nr || []).filter((x) => x !== fighterId);
  note(`уволен из лиги: ${f.name}`);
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
  dedupeChampion(clean);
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


/* ---------- работа с позициями в рейтинге ---------- */
function locateInDiv(div, id) {
  const b = state.board[div] || { pos: {}, nr: [] };
  for (let i = 1; i <= 15; i++) if (b.pos?.[i] === id) return { where: 'pos', index: i };
  const ni = (b.nr || []).indexOf(id);
  if (ni >= 0) return { where: 'nr', index: ni };
  if (b.champion === id) return { where: 'champ', index: 0 };
  return null;
}

// сдвиг места победителя/проигравшего; null = без изменений
function shiftPos(where, index, delta) {
  if (where !== 'pos') return null;
  const v = index - delta; // delta>0 подъём (меньше номер — выше)
  return Math.max(1, Math.min(15, v));
}

// подсказка: куда поставить бойцов после боя
function suggestRanks({ winnerId, loserId, method, how }) {
  const w = byId(winnerId);
  const l = byId(loserId);
  if (!w || !l) return { error: 'бойца нет в ростере' };
  if (w.div !== l.div) return { error: 'бойцы из разных дивизионов — рейтинги не пересекаются' };
  const div = w.div;
  const wPos = locateInDiv(div, winnerId);
  const lPos = locateInDiv(div, loserId);

  const fin = method === 'KO' || method === 'TKO' || method === 'Sbm';
  const boring = how === 'boring';
  const dominant = how === 'dominant';

  let newW = null;
  let newL = null;
  let explain = '';

  if (!lPos) {
    // соперника нет в рейтинге -> победа мало что даёт
    if (!wPos) {
      newW = { where: 'nr', index: 0 };
      explain = 'Никого нет в рейтинге: победитель встаёт первым в N/R.';
    } else {
      newW = { where: wPos.where, index: wPos.index };
      explain = 'Соперник вне рейтинга: победитель не двигается.';
    }
  } else if (lPos.where === 'nr' && (!wPos || wPos.where === 'nr')) {
    newW = { where: 'nr', index: 0 };
    newL = { where: 'nr', index: 3 };
    explain = 'Два N/R: победитель становится N/R №1, проигравший уходит в конец N/R.';
  } else if (lPos.where === 'pos' && wPos && wPos.where === 'pos') {
    const gap = wPos.index - lPos.index;
    let target = lPos.index;
    if (fin && !boring) target = lPos.index - 1;
    if (!fin && boring) target = Math.min(15, wPos.index - 1);
    target = Math.max(1, Math.min(15, target));
    if (boring && target < wPos.index) target = wPos.index;
    newW = { where: 'pos', index: target };
    let lTarget = lPos.index + 1;
    if (gap >= 4) lTarget += 1;
    if (fin) lTarget += 1;
    newL = { where: 'pos', index: Math.min(15, Math.max(lPos.index + 1, lTarget)) };
    explain = `Зеркало${fin ? ' + финиш' : ''}${boring ? ' + скучное решение' : ''}: победитель на ${target}, проигравший на ${newL.index}.`;
  } else if (lPos.where === 'pos' && (!wPos || wPos.where === 'nr')) {
    const target = fin && !boring ? Math.min(15, lPos.index - 1) : lPos.index;
    newW = { where: 'pos', index: target };
    newL = { where: 'pos', index: Math.min(15, lPos.index + 2) };
    explain = `N/R бьёт топ: победитель влетает на ${target}, проигравший падает на ${newL.index}.`;
  } else if (lPos.where === 'nr' && wPos && wPos.where === 'pos') {
    if (fin) {
      newW = { where: wPos.where, index: wPos.index };
      newL = { where: 'nr', index: 3 };
      explain = 'Топ бьёт N/R: победитель почти не двигается, N/R уходит в конец.';
    } else {
      newW = { where: wPos.where, index: Math.min(15, wPos.index + 2) };
      newL = { where: 'nr', index: 3 };
      explain = `Топ проиграл N/R: падение на ${newW.index}, новичок уходит в конец N/R.`;
    }
  } else if (!wPos && lPos.where === 'champ') {
    newW = { where: 'champ', index: 0 };
    newL = { where: 'pos', index: 1 };
    explain = 'Смена чемпиона: пояс победителю, экс-чемпион — №1.';
  }

  return { div, newW, newL, explain };
}

/* ---------- рейтинги ---------- */
// Доска рейтингов: 15 пронумерованных мест + N/R. Заполняется вручную из админки.
// Пока владелец не поставил бойца — место пустое.
const rankRec = (id) => state.ranks[id] || { w: 0, l: 0, d: 0 };
const boardOf = (div) => state.board[div] || { pos: {}, nr: [] };

// чемпион не дублируется в топ-15 и N/R
function dedupeChampion(board) {
  if (!board?.champion) return board;
  for (let i = 1; i <= 15; i++) if (board.pos?.[i] === board.champion) delete board.pos[i];
  board.nr = (board.nr || []).filter((x) => x !== board.champion);
  return board;
}

function divisionRanks(div) {
  const b = boardOf(div);
  const row = (id) =>
    id && byId(id)
      ? {
          id,
          name: byId(id).name,
          country: byId(id).country || null,
          owner: state.owners[id] || null,
          rec: rankRec(id),
        }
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
          country: byId(id).country || null,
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
