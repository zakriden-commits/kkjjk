// ============ SASFC frontend ============
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opt) => {
  const r = await fetch(url, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Ошибка сервера');
  return j;
};
const post = (url, body) =>
  api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

let SITE = null;
let token = sessionStorage.getItem('sasfc_admin') || null;
let me = JSON.parse(localStorage.getItem('sasfc_me') || 'null');

const toast = (msg) => {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('on'), 3200);
};

/* ====================== ОПРОС ====================== */
const QUIZ = [
  {
    q: 'Шаришь за твиттеры за бойца — знаешь, что нужно активно твиттить в чате лиги?',
    opts: ['Да, знаю и буду', 'Слышал что-то', 'Нет, впервые'],
    ok: [0],
  },
  {
    q: 'Что такое твиттер бойца в SASFC?',
    opts: ['Фото бойца + текст от его лица в чат лиги', 'Обычный мем в чате', 'Просто комментарий под постом'],
    ok: [0],
  },
  {
    q: 'Как часто нужно твиттить?',
    opts: ['Постоянно — это топливо карьеры', 'Раз в неделю хватит', 'Не обязательно вообще'],
    ok: [0],
  },
  {
    q: 'Кто проводит бой твоего бойца?',
    opts: ['Бот в UFC 3 — консоль не нужна', 'Я сам на PlayStation', 'Никто, бои выдуманные'],
    ok: [0],
  },
  {
    q: 'Что будет, если ты будешь пассивным и перестанешь твиттить?',
    opts: ['Могут забрать бойца', 'Ничего', 'Лига будет ждать сколько нужно'],
    ok: [0],
  },
  {
    q: 'Что нужно сделать, когда выбрал свободного бойца на сайте?',
    opts: ['Написать @sasnytg в ЛС и получить подтверждение', 'Просто нажать кнопку — и всё', 'Ничего не нужно'],
    ok: [0],
  },
];

let quizScore = 0;
let quizAnswers = [];
const gateDone = () => localStorage.getItem('sasfc_gate') === '1';

function renderQuiz() {
  const wrap = $('#quiz');
  quizScore = 0;
  quizAnswers = [];
  wrap.innerHTML = QUIZ.map(
    (q, i) => `<div class="q-item" data-i="${i}">
      <div class="q-index">Вопрос ${String(i + 1).padStart(2, '0')} / ${String(QUIZ.length).padStart(2, '0')}</div>
      <p class="q-q">${esc(q.q)}</p>
      <div class="q-opts">
        ${q.opts.map((o, j) => `<button type="button" class="q-opt" data-i="${i}" data-j="${j}">${esc(o)}</button>`).join('')}
      </div>
      <div class="q-note" id="note-${i}"></div>
    </div>`
  ).join('');

  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('.q-opt');
    if (!b) return;
    const i = +b.dataset.i;
    const j = +b.dataset.j;
    const item = b.closest('.q-item');
    $$('.q-opt', item).forEach((x) => x.classList.remove('on', 'correct', 'wrong'));
    b.classList.add('on');
    quizAnswers[i] = j;
    const correct = QUIZ[i].ok.includes(j);
    const note = $('#note-' + i);
    if (correct) {
      b.classList.add('correct');
      note.textContent = 'Верно.';
      note.style.color = 'var(--green)';
    } else {
      b.classList.add('wrong');
      note.textContent = 'Не совсем. Правильный вариант: ' + QUIZ[i].opts[QUIZ[i].ok[0]] + '.';
      note.style.color = '#d98a8a';
    }
    checkQuizDone();
  });
}

function checkQuizDone() {
  if (quizAnswers.filter((a) => a !== undefined).length < QUIZ.length) return;
  quizScore = quizAnswers.reduce((s, a, i) => s + (QUIZ[i].ok.includes(a) ? 1 : 0), 0);
  setTimeout(showQuizResult, 420);
}

function showQuizResult() {
  $('#quiz').style.display = 'none';
  $('#quiz-result').hidden = false;
  $('#qr-num').textContent = quizScore;
  const titles = {
    6: 'Ты знаешь систему',
    5: 'Почти идеально',
    4: 'Базово в курсе',
    3: 'Есть пробелы',
    2: 'Слабо',
    1: 'Совсем не в теме',
    0: 'Совсем не в теме',
  };
  $('#qr-title').textContent = titles[quizScore] || 'Результат';
  $('#qr-text').textContent =
    quizScore >= 5
      ? 'Ты понимаешь, как живёт лига. Осталось закрепить: правила — это не формальность, а вход в лигу.'
      : 'Пробелы — не приговор, но правила нужно прочитать внимательно: там ответы на все вопросы.';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('#btn-gate-rules').addEventListener('click', () => {
  localStorage.setItem('sasfc_gate', '1');
  enterSite('rules');
});
$('#btn-gate-enter').addEventListener('click', () => {
  localStorage.setItem('sasfc_gate', '1');
  enterSite('home');
  toast('Добро пожаловать в SASFC. Правила — обязательны.');
});

/* ====================== НАВИГАЦИЯ ====================== */
function go(view, anchor) {
  $$('.view').forEach((v) => (v.hidden = v.id !== 'view-' + view));
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (anchor) setTimeout(() => {
    const el = document.getElementById(anchor);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 60);
  if (view === 'rules') startTweetDemo();
  if (view === 'ranks') loadRanks().catch(() => {});
}

function enterSite(view = 'home', anchor) {
  $('#gate').style.display = 'none';
  go(view, anchor);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-go]');
  if (!a) return;
  e.preventDefault();
  go(a.dataset.go, a.dataset.anchor);
  if (!gateDone()) $('#gate').style.display = 'none';
});

/* ====================== ТИКЕР ====================== */
function renderTicker() {
  const items = [
    '<b>SASFC</b> — виртуальная лига ММА',
    'Ростер: <b>EA SPORTS UFC 3</b>',
    'Бои без PS — <b>за тебя играет бот</b>',
    'Владелец лиги — <b>@sasnytg</b>',
    'Твиттер — <b>твоё топливо</b>',
    'Пассивность — <b>причина потерять бойца</b>',
    'Мейн и ко-мейн — <b>5 раундов</b>',
  ].join('');
  const line = `<span class="tick-item">${items}</span>`;
  $('#ticker-track').innerHTML = line.repeat(2).replace(/<\/span><span/g, '</span><span class="tick-sep">◆</span><span');
}

/* ====================== ДАННЫЕ ====================== */
async function loadSite() {
  SITE = await api('/api/site');
  $('#hero-stats').innerHTML = `
    <div class="hstat"><b>${SITE.stats.total}</b><span>бойцов</span></div>
    <div class="hstat"><b>${SITE.divisions.length}</b><span>дивизионов</span></div>
    <div class="hstat"><b>${SITE.stats.free}</b><span>свободно</span></div>
    <div class="hstat"><b>${SITE.stats.busy}</b><span>занято</span></div>`;
  renderFreePreview();
  renderRoster();
}

function fighterCard(f, opts = {}) {
  const owner = f.owner;
  const busy = !!owner;
  const ini = f.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return `<div class="fcard ${busy ? 'busy' : 'free'}" data-id="${f.id}">
    <div class="f-photo">
      ${f.photo ? `<img src="fighters/${f.id}.jpg" alt="" loading="lazy">` : `<span class="f-ini">${esc(ini)}</span>`}
    </div>
    <div class="f-name">
      ${esc(f.name)}
      <span class="f-state ${busy ? 'busy' : 'free'}">${busy ? 'занят' : 'свободен'}</span>
      ${busy && opts.showOwner !== false ? `<span class="f-owner">${esc(owner.nick)}${owner.tg ? ' · ' + esc(owner.tg) : ''}</span>` : ''}
    </div>
  </div>`;
}

function renderFreePreview() {
  const free = [];
  for (const d of SITE.divisions) for (const f of d.fighters) if (!f.owner) free.push(f);
  $('#free-preview').innerHTML = free.slice(0, 12).map((f) => fighterCard(f, { showOwner: false })).join('');
  bindFighterCards($('#free-preview'));
}

function renderRoster() {
  const search = ($('#roster-search')?.value || '').trim().toLowerCase();
  const onlyFree = $('#only-free')?.checked;
  $('#roster').innerHTML = SITE.divisions
    .map((d) => {
      let list = d.fighters;
      if (search) list = list.filter((f) => f.name.toLowerCase().includes(search));
      if (onlyFree) list = list.filter((f) => !f.owner);
      if (!list.length) return '';
      const freeCount = d.fighters.filter((f) => !f.owner).length;
      return `<section class="div-block">
        <div class="div-head">
          <h2>${esc(d.name)}</h2>
          <span class="div-en">${esc(d.en)} · ${esc(d.limit)}</span>
          <span class="div-count">свободно ${freeCount} <span>/ ${d.fighters.length}</span></span>
        </div>
        <div class="roster-grid">${list.map((f) => fighterCard(f)).join('')}</div>
      </section>`;
    })
    .join('') || '<p class="muted">Ничего не найдено.</p>';
  bindFighterCards($('#roster'));
}

function bindFighterCards(root) {
  $$('.fcard', root).forEach((c) =>
    c.addEventListener('click', () => openFighter(c.dataset.id))
  );
}

$('#roster-search').addEventListener('input', renderRoster);
$('#only-free').addEventListener('change', renderRoster);

/* ====================== КАРТОЧКА БОЙЦА ====================== */
function findFighter(id) {
  for (const d of SITE.divisions) {
    const f = d.fighters.find((x) => x.id === id);
    if (f) return { f, d };
  }
  return null;
}

function openFighter(id) {
  const found = findFighter(id);
  if (!found) return;
  const { f, d } = found;
  const busy = !!f.owner;
  const ini = f.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  $('#fighter-modal-body').innerHTML = `
    <div class="fm-top">
      <div class="fm-photo">
        ${f.photo ? `<img src="fighters/${f.id}.jpg" alt="">` : `<span class="f-ini">${esc(ini)}</span>`}
      </div>
      <div>
        <div class="fm-div">${esc(d.name)} · ${esc(d.limit)}</div>
        <h2 class="fm-name">${esc(f.name)}</h2>
        <div class="fm-state ${busy ? 'busy' : 'free'}">${busy ? 'занят — боец в лиге' : 'свободен — можно взять'}</div>
        ${busy ? `<p class="muted small" style="margin-top:8px">Владелец: <b style="color:var(--gold)">${esc(f.owner.nick)}</b>${f.owner.tg ? ' · ' + esc(f.owner.tg) : ''}</p>` : ''}
      </div>
    </div>
    ${
      busy
        ? `<div class="fm-box"><p class="muted small">Этот боец занят. Возьми другого свободного бойца из ростера.</p></div>`
        : `<div class="fm-box">
             <p style="margin-top:0"><b>Порядок действий</b></p>
             <ol class="steps">
               <li>Заполни поля ниже и нажми «Я беру этого бойца».</li>
               <li>Сайт покажет подтверждение — сделай скриншот.</li>
               <li>Напиши в ЛС <a href="https://t.me/sasnytg" target="_blank" rel="noopener">@sasnytg</a>, что берёшь бойца, и приложи скриншот.</li>
               <li>Только после подтверждения владельца боец становится твоим.</li>
             </ol>
             <label>Твой ник</label>
             <input type="text" id="pick-nick" placeholder="например, Deni" value="${me ? esc(me.nick) : ''}">
             <label>Твой Telegram</label>
             <input type="text" id="pick-tg" placeholder="@nickname" value="${me ? esc(me.tg) : ''}">
             <div class="err" id="pick-err"></div>
             <button class="btn gold" id="btn-pick" style="margin-top:14px">Я беру этого бойца</button>
             <div id="pick-result"></div>
           </div>`
    }`;

  $('#fighter-modal').hidden = false;

  const btn = $('#btn-pick');
  if (btn)
    btn.addEventListener('click', async () => {
      const nick = $('#pick-nick').value.trim();
      const tg = $('#pick-tg').value.trim();
      const err = $('#pick-err');
      err.textContent = '';
      try {
        await post('/api/pick', { fighterId: f.id, nick, tg });
        me = { nick, tg };
        localStorage.setItem('sasfc_me', JSON.stringify(me));
        $('#pick-result').innerHTML = `
          <div class="picked-box">
            <b>Вы взяли этого бойца.</b><br>
            ${esc(f.name)} — ${esc(d.name)}.<br>
            Заявка: ${esc(nick)} · ${esc(tg)}.<br><br>
            <b>Сделай скриншот этого сообщения</b> и отправь его в ЛС
            <a href="https://t.me/sasnytg" target="_blank" rel="noopener">@sasnytg</a>.
            Пока владелец не подтвердил — боец не твой.
          </div>`;
        btn.remove();
        toast('Заявка отправлена. Подтверди её в ЛС @sasnytg');
        await loadSite();
      } catch (e) {
        err.textContent = e.message;
      }
    });
}

$$('[data-close]').forEach((b) => b.addEventListener('click', () => (b.closest('.modal').hidden = true)));
$$('.modal').forEach((m) =>
  m.addEventListener('click', (e) => {
    if (e.target === m) m.hidden = true;
  })
);

/* ====================== РЕЙТИНГИ ====================== */
let RANKS = null;
let rankView = 'div';

const rowHtml = (label, f, extra) => `<div class="rank-row ${f ? '' : 'empty'}">
  <span class="rr-pos">${label}</span>
  ${
    f
      ? `<span class="rr-name">${esc(f.name)}${extra && f.divName ? `<em class="rr-div">${esc(f.divName)}</em>` : ''}</span>
         <span class="rr-owner">${f.owner ? esc(f.owner.nick) : ''}</span>
         <span class="rr-rec">${f.rec.w}-${f.rec.l}${f.rec.d ? '-' + f.rec.d : ''}</span>`
      : `<span class="rr-name empty-name">—</span><span class="rr-owner"></span><span class="rr-rec"></span>`
  }
</div>`;

function p4pHtml() {
  const p = RANKS.p4p;
  const posRows = p.positions.map((x) => rowHtml(x.pos, x.fighter, true)).join('');
  const nrRows = p.nr.map((x) => rowHtml('N/R', x.fighter, true)).join('');
  return `<section class="rank-div">
    <div class="rd-head"><h2>P4P — вне весовых категорий</h2><span class="rd-en">Pound for Pound</span>
      <span class="rd-count">${p.filled ? p.filled + ' в рейтинге' : 'пусто'}</span></div>
    <p class="muted small" style="margin:0 0 14px">Лучшие бойцы лиги независимо от веса. Составляется владельцем вручную.</p>
    <div class="rank-table">
      <div class="rank-row head"><span class="rr-pos">#</span><span class="rr-name">Боец</span><span class="rr-owner">Владелец</span><span class="rr-rec">W-L</span></div>
      ${posRows}
    </div>
    <div class="nr-block">
      <div class="nr-head">N/R</div>
      ${nrRows}
    </div>
  </section>`;
}

async function loadRanks() {
  RANKS = await api('/api/ranks');
  const upd = $('#ranks-updated');
  if (upd)
    upd.textContent = RANKS.updated
      ? 'обновлено ' + new Date(RANKS.updated).toLocaleString('ru-RU')
      : 'рейтинги ещё не заполнены';

  const wrap = $('#ranks');
  if (!wrap) return;

  if (rankView === 'p4p') {
    wrap.innerHTML = p4pHtml();
    return;
  }

  wrap.innerHTML = RANKS.divisions
    .map((d) => {
      const champ = d.champion
        ? `<div class="champ-row">
             <span class="champ-belt">C</span>
             <span class="champ-name">${esc(d.champion.name)}</span>
             ${d.champion.owner ? `<span class="champ-owner">${esc(d.champion.owner.nick)}</span>` : ''}
           </div>`
        : `<div class="champ-row vacant"><span class="champ-belt">C</span><span class="champ-name">пояс вакантен</span></div>`;

      const posRows = d.positions
        .map(
          (p) => `<div class="rank-row ${p.fighter ? '' : 'empty'}">
          <span class="rr-pos">${p.pos}</span>
          ${
            p.fighter
              ? `<span class="rr-name">${esc(p.fighter.name)}</span>
                 <span class="rr-owner">${p.fighter.owner ? esc(p.fighter.owner.nick) : ''}</span>
                 <span class="rr-rec">${p.fighter.rec.w}-${p.fighter.rec.l}${p.fighter.rec.d ? '-' + p.fighter.rec.d : ''}</span>`
              : `<span class="rr-name empty-name">—</span><span class="rr-owner"></span><span class="rr-rec"></span>`
          }
        </div>`
        )
        .join('');

      const nrRows = d.nr
        .map(
          (p) => `<div class="rank-row nr-row ${p.fighter ? '' : 'empty'}">
          <span class="rr-pos">N/R</span>
          ${
            p.fighter
              ? `<span class="rr-name">${esc(p.fighter.name)}</span>
                 <span class="rr-owner">${p.fighter.owner ? esc(p.fighter.owner.nick) : ''}</span>
                 <span class="rr-rec">${p.fighter.rec.w}-${p.fighter.rec.l}${p.fighter.rec.d ? '-' + p.fighter.rec.d : ''}</span>`
              : `<span class="rr-name empty-name">—</span><span class="rr-owner"></span><span class="rr-rec"></span>`
          }
        </div>`
        )
        .join('');

      return `<section class="rank-div">
        <div class="rd-head"><h2>${esc(d.name)}</h2><span class="rd-en">${esc(d.en)}</span>
          <span class="rd-count">${d.filled ? d.filled + ' в рейтинге' : 'пусто'}</span></div>
        ${champ}
        <div class="rank-table">
          <div class="rank-row head"><span class="rr-pos">#</span><span class="rr-name">Боец</span><span class="rr-owner">Владелец</span><span class="rr-rec">W-L</span></div>
          ${posRows}
        </div>
        <div class="nr-block">
          <div class="nr-head">N/R</div>
          ${nrRows}
        </div>
      </section>`;
    })
    .join('');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rk]');
  if (!b) return;
  rankView = b.dataset.rk;
  $$('[data-rk]').forEach((x) => x.classList.toggle('on', x === b));
  loadRanks().catch(() => {});
});

/* ====================== ПРАВИЛА: навигация и демо ====================== */
const RULES = [
  ['contract', 'Контракт'],
  ['twitter', 'Твиттеры'],
  ['fights', 'Бои'],
  ['activity', 'Активность'],
  ['ranks', 'Рейтинги'],
  ['trade', 'Запрет обменов'],
  ['assistants', 'Помощники'],
  ['disagree', 'Не согласен'],
];
function renderRuleNav() {
  $('#rule-nav').innerHTML = RULES.map(([id, t]) => `<a data-rule="${id}">${t}</a>`).join('');
  $$('#rule-nav a').forEach((a) =>
    a.addEventListener('click', () => {
      document.getElementById(a.dataset.rule).scrollIntoView({ behavior: 'smooth', block: 'start' });
    })
  );
}
let demoStarted = false;
function startTweetDemo() {
  if (demoStarted) return;
  demoStarted = true;
  const el = $('#td-typed');
  const text = 'Я не проигрываю. Я просто отдаю людям шанс дожить до решения судей.';
  let i = 0;
  const step = () => {
    if (i <= text.length) {
      el.textContent = text.slice(0, i++);
      setTimeout(step, 38);
    } else {
      setTimeout(() => {
        el.textContent = '';
        i = 0;
        step();
      }, 4200);
    }
  };
  setTimeout(step, 700);
}

/* ====================== ЗАЯВКА ПОМОЩНИКОМ ====================== */
const answers = {};
$$('.yesno').forEach((box) => {
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('button', box).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    answers[box.dataset.name] = b.dataset.val;
  });
});

const APPLY_QUESTIONS = [
  ['ready', 'Готовы в помощники?'],
  ['ranks', 'Готовы обновлять рейтинги лиги после каждого карда?'],
  ['channel', 'Готовы закидывать твиттеры из чата в канал лиги?'],
  ['order', 'Готовы следить за порядком участников (чат и ЛС) и сообщать владельцу @sasnytg?'],
  ['test', 'Тест: на какое место поднять бойца с 15-го при (а) нокауте топ-5, (б) сабмишене топ-8, (в) скучном решении?'],
  ['essence', 'В чём суть виртуальной лиги SASFC?'],
];

$('#apply-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const nick = String(fd.get('nick') || '').trim();
  const tg = String(fd.get('tg') || '').trim();
  const test = String(fd.get('test') || '').trim();
  const essence = String(fd.get('essence') || '').trim();
  const err = $('#apply-err');
  err.textContent = '';

  if (!nick || !tg) return (err.textContent = 'Укажи ник и Telegram.');
  if (!answers.ready) return (err.textContent = 'Ответь на все вопросы (да/нет).');
  for (const [k] of APPLY_QUESTIONS.slice(0, 4))
    if (!answers[k]) return (err.textContent = 'Ответь на все вопросы (да/нет).');
  if (test.length < 40) return (err.textContent = 'Тест: напиши развёрнутый ответ по пунктам а, б, в.');
  if (essence.length < 40) return (err.textContent = 'Расскажи суть лиги своими словами (минимум пару предложений).');

  const payload = { ...answers, test, essence };
  $('#apply-form').hidden = true;
  $('#apply-loading').hidden = false;

  try {
    await post('/api/application', { nick, tg, answers: payload });
  } catch {}

  setTimeout(() => {
    $('#apply-loading').hidden = true;
    $('#apply-done').hidden = false;
    const lines = [
      'SASFC — ЗАЯВКА ПОМОЩНИКОМ',
      '==============================',
      `Дата: ${new Date().toLocaleString('ru-RU')}`,
      `Ник: ${nick}`,
      `Telegram: ${tg}`,
      '',
      'ОТВЕТЫ НА ВОПРОСЫ',
      '------------------------------',
      ...APPLY_QUESTIONS.map(([k, q], i) => `${i + 1}. ${q}\n   Ответ: ${payload[k] || '—'}\n`),
      '',
      '------------------------------',
      'Отправлено на проверку владельцу лиги SASFC — @sasnytg',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const btn = $('#btn-download');
    btn.onclick = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `SASFC-заявка-${nick.replace(/\s+/g, '_')}.txt`;
      a.click();
    };
  }, 1600);
});

/* ====================== АДМИНКА ====================== */
$('#btn-admin-open').addEventListener('click', () => {
  $('#admin-modal').hidden = false;
  if (token) {
    $('#admin-login').hidden = true;
    $('#admin-panel').hidden = false;
    loadAdmin();
  } else {
    $('#admin-login').hidden = false;
    $('#admin-panel').hidden = true;
    setTimeout(() => $('#admin-pass').focus(), 100);
  }
});

$('#btn-admin-login').addEventListener('click', async () => {
  try {
    const r = await post('/api/admin/login', { password: $('#admin-pass').value });
    token = r.token;
    sessionStorage.setItem('sasfc_admin', token);
    $('#admin-err').textContent = '';
    $('#admin-pass').value = '';
    $('#admin-login').hidden = true;
    $('#admin-panel').hidden = false;
    loadAdmin();
  } catch (e) {
    $('#admin-err').textContent = e.message;
  }
});
$('#admin-pass').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#btn-admin-login').click();
});

$('#btn-admin-logout').addEventListener('click', () => {
  token = null;
  sessionStorage.removeItem('sasfc_admin');
  $('#admin-login').hidden = false;
  $('#admin-panel').hidden = true;
});

$$('.admin-tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    $$('.admin-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('.atab').forEach((t) => t.classList.toggle('on', t.id === 'atab-' + b.dataset.atab));
  })
);

const adminApi = async (url, body) =>
  api(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-token': token },
    body: JSON.stringify(body || {}),
  });

async function loadAdmin() {
  let st;
  try {
    st = await api('/api/admin/state', { headers: { 'x-admin-token': token } });
  } catch (e) {
    token = null;
    sessionStorage.removeItem('sasfc_admin');
    $('#admin-panel').hidden = true;
    $('#admin-login').hidden = false;
    $('#admin-err').textContent = 'Сессия истекла, войди заново.';
    return;
  }

  const busyCount = Object.keys(st.owners).length;
  $('#admin-count').textContent = `занято ${busyCount} из ${st.divisions.reduce((s, d) => s + d.fighters.length, 0)}`;
  $('#badge-req').textContent = st.requests.length;

  $('#admin-divisions').innerHTML = st.divisions
    .map(
      (d) => `<div class="adiv">
      <div class="adiv-head"><h3>${esc(d.name)}</h3><span>${d.en}</span></div>
      <div class="arows">${d.fighters
        .map((f) => {
          const o = f.owner;
          return `<div class="arow ${o ? 'busy' : ''}">
            <div class="an">
              <b>${esc(f.name)}</b>
              ${o ? `<span class="ao">занят: ${esc(o.nick)} ${o.tg ? '<i>· ' + esc(o.tg) + '</i>' : ''}</span>` : '<span class="ao"><i>свободен</i></span>'}
            </div>
            <div class="aact">
              ${f.photo ? `<button class="off" data-photo-del="${f.id}" title="удалить фото">фото ✕</button>` : `<button data-photo="${f.id}" title="загрузить фото">+ фото</button>`}
              ${
                o
                  ? `<button data-release="${f.id}" class="off">Снять</button>
             <button data-fire="${f.id}" class="off">Уволить</button>`
                  : `<form data-assign="${f.id}">
                       <input name="nick" placeholder="ник" required>
                       <input name="tg" placeholder="@tg">
                       <button>Занять</button>
                     </form>`
              }
            </div>
          </div>`;
        })
        .join('')}</div>
    </div>`
    )
    .join('');

  applyAdminFilter();

  $$('[data-photo]').forEach((b) =>
    b.addEventListener('click', () => pickPhoto(b.dataset.photo))
  );
  $$('[data-photo-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Удалить фото бойца?')) return;
      await adminApi('/api/admin/photo-delete', { fighterId: b.dataset.photoDel });
      await loadAdmin();
      await loadSite();
    })
  );

  $$('[data-fire]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Уволить бойца из лиги? Он исчезнет из всех рейтингов (включая P4P).')) return;
      await adminApi('/api/admin/fire', { fighterId: b.dataset.fire });
      toast('Боец уволен и убран из рейтингов');
      await loadAdmin();
      await loadSite();
      await loadRanks().catch(() => {});
    })
  );

  $$('[data-release]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Снять отметку занятости? Боец снова станет свободным.')) return;
      await adminApi('/api/admin/release', { fighterId: b.dataset.release });
      toast('Боец освобождён');
      await loadAdmin();
      await loadSite();
      await loadRanks().catch(() => {});
    })
  );
  $$('[data-assign]').forEach((f) =>
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      try {
        await adminApi('/api/admin/assign', {
          fighterId: f.dataset.assign,
          nick: fd.get('nick'),
          tg: fd.get('tg'),
        });
        toast('Боец отмечен как занятый');
        await loadAdmin();
        await loadSite();
        await loadRanks().catch(() => {});
      } catch (err) {
        toast(err.message);
      }
    })
  );

  $('#admin-requests').innerHTML = st.requests.length
    ? st.requests
        .map(
          (r) => `<div class="req">
        <div class="req-head">
          <span class="rf">${esc(r.fighterName)}</span>
          <span>
            <button class="btn tiny" data-approve="${r.id}" data-f="${r.fighterId}" data-nick="${esc(r.nick)}" data-tg="${esc(r.tg)}">Занять</button>
            <button class="btn tiny danger" data-drop="${r.id}">Удалить</button>
          </span>
        </div>
        <div class="rm">${esc(r.nick)} · ${esc(r.tg)} · ${new Date(r.ts).toLocaleString('ru-RU')}</div>
      </div>`
        )
        .join('')
    : '<p class="muted">Заявок нет.</p>';

  $$('[data-approve]').forEach((b) =>
    b.addEventListener('click', async () => {
      await adminApi('/api/admin/assign', {
        fighterId: b.dataset.f,
        nick: b.dataset.nick,
        tg: b.dataset.tg,
      });
      await adminApi('/api/admin/request/done', { id: b.dataset.approve });
      toast('Боец закреплён');
      await loadAdmin();
      await loadSite();
      await loadRanks().catch(() => {});
    })
  );
  $$('[data-drop]').forEach((b) =>
    b.addEventListener('click', async () => {
      await adminApi('/api/admin/request/done', { id: b.dataset.drop });
      await loadAdmin();
    })
  );

  $('#admin-apps').innerHTML = st.applications.length
    ? st.applications
        .map(
          (a) => `<div class="app">
        <div class="app-head">
          <span><b style="color:var(--gold)">${esc(a.nick)}</b> · ${esc(a.tg)}</span>
          <span class="muted small">${new Date(a.ts).toLocaleString('ru-RU')}</span>
        </div>
        <pre>${esc(
          Object.entries(a.answers)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')
        )}</pre>
      </div>`
        )
        .join('')
    : '<p class="muted">Заявок в команду нет.</p>';

  renderRankEditor(st);

  $('#admin-log').innerHTML = `<div class="alog">${st.log
    .map((l) => `<div><b>${new Date(l.ts).toLocaleTimeString('ru-RU')}</b> — ${esc(l.text)}</div>`)
    .join('')}</div>`;
}

$('#btn-reset').addEventListener('click', async () => {
  if (!confirm('Сбросить ВСЕ отметки занятости? Действие необратимо.')) return;
  await adminApi('/api/admin/reset', { confirm: 'RESET' });
  toast('Ростер сброшен');
  await loadAdmin();
  await loadSite();
});

/* ====================== АДМИН: РЕЙТИНГИ ====================== */
let ADM = null;

function renderRankEditor(st) {
  ADM = st;
  const sel = $('#rk-div');
  if (!sel) return;
  if (!sel.options.length) {
    sel.innerHTML = st.divisions.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
    sel.addEventListener('change', () => drawRankEditor());
  }
  drawRankEditor();
}

let adRankMode = 'div';

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rkmode]');
  if (!b) return;
  adRankMode = b.dataset.rkmode;
  $$('[data-rkmode]').forEach((x) => x.classList.toggle('on', x === b));
  const sel = $('#rk-div');
  const p4pBtn = b.dataset.rkmode === 'p4p';
  sel.style.display = p4pBtn ? 'none' : '';
  drawRankEditor();
});

function drawRankEditor() {
  if (!ADM) return;
  if (adRankMode === 'p4p') return drawP4pEditor();
  const divId = $('#rk-div').value;
  const d = ADM.divisions.find((x) => x.id === divId);
  if (!d) return;

  const board = ADM.board?.[divId] || { pos: {}, nr: [], champion: null };
  const all = SITE.divisions.find((x) => x.id === divId)?.fighters || [];
  const opts = (selected) =>
    `<option value="">— пусто —</option>` +
    all
      .map(
        (f) =>
          `<option value="${f.id}" ${f.id === selected ? 'selected' : ''}>${esc(f.name)}${f.owner ? ' · ' + esc(f.owner.nick) : ''}</option>`
      )
      .join('');

  let html = `<div class="rk-champ">
    <label>Чемпион дивизиона</label>
    <select data-champ="1">${opts(board.champion || '')}</select>
  </div>
  <div class="rk-list">`;

  for (let i = 1; i <= 15; i++) {
    html += `<div class="rk-line"><span class="rk-num">${i}</span>
      <select data-pos="${i}">${opts(board.pos?.[i] || '')}</select></div>`;
  }
  html += `</div><div class="rk-nr-head">N/R</div><div class="rk-list">`;
  for (let i = 0; i < 4; i++) {
    html += `<div class="rk-line"><span class="rk-num">N/R</span>
      <select data-nr="${i}">${opts(board.nr?.[i] || '')}</select></div>`;
  }
  html += `</div>
  <div class="rk-actions">
    <button class="btn gold" id="rk-save">Сохранить рейтинги</button>
    <button class="btn tiny danger" id="rk-clear">Очистить дивизион</button>
    <span class="muted small" id="rk-msg"></span>
  </div>`;

  $('#rk-editor').innerHTML = html;
  renderAfterFight(divId);

  $('#rk-save').addEventListener('click', async () => {
    const pos = {};
    $$('#rk-editor [data-pos]').forEach((s) => {
      if (s.value) pos[s.dataset.pos] = s.value;
    });
    const nr = $$('#rk-editor [data-nr]').map((s) => s.value).filter(Boolean);
    const champion = $('#rk-editor [data-champ]').value || null;
    try {
      await adminApi('/api/admin/ranks/board', { div: divId, pos, nr, champion });
      $('#rk-msg').textContent = 'сохранено';
      toast('Рейтинги обновлены');
      await loadAdmin();
      await loadRanks().catch(() => {});
    } catch (e) {
      toast(e.message);
    }
  });

  $('#rk-clear').addEventListener('click', async () => {
    if (!confirm('Очистить весь дивизион в рейтингах?')) return;
    await adminApi('/api/admin/ranks/board', { div: divId, pos: {}, nr: [], champion: null });
    toast('Дивизион очищен');
    await loadAdmin();
    await loadRanks().catch(() => {});
  });
}

function renderAfterFight(divId) {
  const box = $('#rk-after');
  if (!box) return;
  const all = SITE.divisions.find((x) => x.id === divId)?.fighters || [];

  // только те, кто уже в рейтинге дивизиона (или взяты в лигу)
  const inBoard = all.filter((f) => f.owner);

  const opts = (sel) =>
    `<option value="">— боец —</option>` +
    inBoard
      .map((f) => `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(f.name)}</option>`)
      .join('');

  box.innerHTML = `<div class="af-box">
    <div class="af-head">После боя — пересчёт рейтинга</div>
    <p class="muted small" style="margin-top:0">
      Выбери бойцов и как закончился бой — сайт посчитает, куда их поставить. Потом жмёшь «Применить».
      Из рейтинга боец уходит только при увольнении.
    </p>
    <div class="af-row">
      <label>Победитель</label><select id="af-win">${opts('')}</select>
      <label>Проигравший</label><select id="af-lose">${opts('')}</select>
    </div>
    <div class="af-row">
      <label>Способ</label>
      <select id="af-method">
        <option value="KO">KO / TKO</option>
        <option value="Sbm">Сабмишен</option>
        <option value="Dec" selected>Решение</option>
      </select>
      <label>Как прошёл бой</label>
      <select id="af-how">
        <option value="normal" selected>Обычный</option>
        <option value="dominant">Уверенно забрал</option>
        <option value="boring">Скучное решение</option>
      </select>
    </div>
    <div class="af-actions">
      <button class="btn tiny" id="af-calc">Посчитать</button>
      <button class="btn gold" id="af-apply" style="display:none">Применить</button>
    </div>
    <div class="af-out" id="af-out"></div>
  </div>`;

  let pending = null;

  $('#af-calc').addEventListener('click', async () => {
    const winnerId = $('#af-win').value;
    const loserId = $('#af-lose').value;
    if (!winnerId || !loserId) return toast('Выбери победителя и проигравшего');
    if (winnerId === loserId) return toast('Это один и тот же боец');
    try {
      const sug = await adminApi('/api/admin/ranks/suggest', {
        winnerId,
        loserId,
        method: $('#af-method').value,
        how: $('#af-how').value,
      });
      pending = { ...sug, winnerId, loserId };
      const where = (s) =>
        !s ? 'без изменений' : s.where === 'champ' ? 'ЧЕМПИОН' : s.where === 'nr' ? `N/R №${(s.index ?? 0) + 1}` : `№ ${s.index}`;
      $('#af-out').innerHTML = `<div class="af-sug">
        <div><b>${esc(byIdFront(winnerId))}</b> → ${where(sug.newW)}</div>
        <div><b>${esc(byIdFront(loserId))}</b> → ${where(sug.newL)}</div>
        <div class="af-expl">${esc(sug.explain || '')}</div>
      </div>`;
      $('#af-apply').style.display = '';
    } catch (e) {
      toast(e.message);
    }
  });

  $('#af-apply').addEventListener('click', async () => {
    if (!pending) return;
    try {
      await adminApi('/api/admin/ranks/apply', {
        div: divId,
        winnerId: pending.winnerId,
        loserId: pending.loserId,
        newW: pending.newW,
        newL: pending.newL,
      });
      toast('Рейтинг пересчитан');
      $('#af-apply').style.display = 'none';
      await loadAdmin();
      await loadRanks().catch(() => {});
    } catch (e) {
      toast(e.message);
    }
  });
}

function byIdFront(id) {
  for (const d of SITE.divisions) {
    const f = d.fighters.find((x) => x.id === id);
    if (f) return f.name;
  }
  return id;
}

function drawP4pEditor() {
  const all = SITE.divisions.flatMap((d) => d.fighters.map((f) => ({ ...f, divName: d.name })));
  const board = ADM.p4p || { pos: {}, nr: [] };
  const opts = (sel) =>
    `<option value="">— пусто —</option>` +
    all
      .map(
        (f) =>
          `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(f.name)} · ${esc(f.divName)}${f.owner ? ' · ' + esc(f.owner.nick) : ''}</option>`
      )
      .join('');

  let html = `<div class="rk-list">`;
  for (let i = 1; i <= 15; i++)
    html += `<div class="rk-line"><span class="rk-num">${i}</span>
      <select data-p4p-pos="${i}">${opts(board.pos?.[i] || '')}</select></div>`;
  html += `</div><div class="rk-nr-head">N/R</div><div class="rk-list">`;
  for (let i = 0; i < 4; i++)
    html += `<div class="rk-line"><span class="rk-num">N/R</span>
      <select data-p4p-nr="${i}">${opts(board.nr?.[i] || '')}</select></div>`;
  html += `</div>
  <div class="rk-actions">
    <button class="btn gold" id="p4p-save">Сохранить P4P</button>
    <button class="btn tiny danger" id="p4p-clear">Очистить P4P</button>
    <span class="muted small" id="rk-msg"></span>
  </div>`;

  $('#rk-editor').innerHTML = html;

  $('#p4p-save').addEventListener('click', async () => {
    const pos = {};
    $$('#rk-editor [data-p4p-pos]').forEach((s) => {
      if (s.value) pos[s.dataset.p4pPos] = s.value;
    });
    const nr = $$('#rk-editor [data-p4p-nr]').map((s) => s.value).filter(Boolean);
    try {
      await adminApi('/api/admin/ranks/p4p', { pos, nr });
      toast('P4P обновлён');
      await loadAdmin();
      await loadRanks().catch(() => {});
    } catch (e) {
      toast(e.message);
    }
  });

  $('#p4p-clear').addEventListener('click', async () => {
    if (!confirm('Очистить P4P?')) return;
    await adminApi('/api/admin/ranks/p4p', { pos: {}, nr: [] });
    toast('P4P очищен');
    await loadAdmin();
    await loadRanks().catch(() => {});
  });
}

/* ====================== BOOT ====================== */
(async function boot() {
  renderTicker();
  renderRuleNav();
  renderQuiz();
  if (gateDone()) $('#gate').style.display = 'none';
  try {
    await loadSite();
  } catch (e) {
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div style="background:#2a1212;color:#ffb0b0;padding:12px;text-align:center;font-size:13px">Сервер недоступен: ${esc(e.message)}</div>`
    );
  }
})();

/* ====== админ: поиск и фото ====== */
function applyAdminFilter() {
  const q = ($('#admin-search')?.value || '').trim().toLowerCase();
  const onlyFree = $('#admin-only-free')?.checked;
  $$('#admin-divisions .adiv').forEach((d) => {
    let shown = 0;
    $$('.arow', d).forEach((r) => {
      const name = r.querySelector('.an b')?.textContent.toLowerCase() || '';
      const busy = r.classList.contains('busy');
      const ok = (!q || name.includes(q)) && (!onlyFree || !busy);
      r.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    d.style.display = shown ? '' : 'none';
  });
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'admin-search') applyAdminFilter();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'admin-only-free') applyAdminFilter();
});

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 620;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('не удалось прочитать изображение'));
    img.src = url;
  });
}

function pickPhoto(fighterId) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    try {
      toast('Обрабатываю фото…');
      const dataUrl = await compressImage(file);
      await adminApi('/api/admin/photo', { fighterId, dataUrl });
      toast('Фото добавлено');
      await loadAdmin();
      await loadSite();
    } catch (e) {
      toast(e.message);
    }
  };
  inp.click();
}
