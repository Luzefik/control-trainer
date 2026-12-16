/* Тренажер «Теорія керування рухом роботів»: інтерфейс.
   Дані: window.TESTS, METHODS, THEORY, LECTURES, GEN (js/gen.js). Прогрес — у localStorage цього браузера. */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LECT_DIR = '../lectures/pptx/';                      // де лежать .pptx (відносно index.html)
const EXAM_AT = new Date('2026-12-17T08:30:00+02:00');
const KEY = 'tk-trainer-v1';

// ---------- стан ----------
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
S.tests = S.tests || {}; S.tasks = S.tasks || {}; S.exams = S.exams || []; S.theory = S.theory || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} stats(); };

const FULL = !!window.LECTURES;                    // слайди є лише в локальній версії
const LECT = window.LECTURES || (window.LECTURES_META || []).map(l => ({ ...l, slides: [] }));
const LN = {}; LECT.forEach(l => LN[l.n] = l.title);
const lname = n => `Лекція ${n}. ${LN[n] || ''}`;
const GENS = GEN.list;
const GBY = Object.fromEntries(GENS.map(g => [g.id, g]));
const MBY = Object.fromEntries(METHODS.map(m => [m.id, m]));
const TBY = Object.fromEntries(TESTS.map(t => [t.id, t]));
const lecNums = [...new Set([...LECT.map(l => l.n), ...TESTS.map(t => t.lec)])].sort((a, b) => a - b);

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c); };
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2200); }

// ---------- заголовок зі статистикою ----------
function stats() {
  const done = Object.keys(S.tests).length;
  let ok = 0, all = 0;
  Object.values(S.tests).forEach(r => { ok += r.ok; all += r.ok + r.bad; });
  const days = Math.max(0, Math.ceil((EXAM_AT - Date.now()) / 864e5));
  const best = S.exams.length ? Math.max(...S.exams.map(e => e.total)) : null;
  $('#stats').innerHTML =
    `<div class="stat"><b>${days}</b><span>${plural(days, 'день', 'дні', 'днів')} до іспиту</span></div>` +
    `<div class="stat"><b>${done}/${TESTS.length}</b><span>тестів пройдено</span></div>` +
    `<div class="stat"><b>${all ? Math.round(100 * ok / all) + '%' : '—'}</b><span>правильних відповідей</span></div>` +
    `<div class="stat"><b>${best == null ? '—' : fmt(best)}</b><span>найкращий пробний / 30</span></div>`;
}
const fmt = x => (Math.round(x * 100) / 100).toString().replace('.', ',');

// ---------- маршрутизація ----------
let route = [];
function go() {
  route = (location.hash.slice(1) || 'home').split('/').map(decodeURIComponent);
  const v = VIEWS[route[0]] ? route[0] : 'home';
  $$('section[data-view]').forEach(s => s.classList.toggle('on', s.dataset.view === v));
  $$('#tabs a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + v));
  VIEWS[v]($(`section[data-view="${v}"]`), route.slice(1));
}
function setHash(h) { history.replaceState(null, '', '#' + h); }

// ---------- ОГЛЯД ----------
let cdTimer;
function vHome(el) {
  const perLec = n => ({ t: TESTS.filter(t => t.lec === n).length, g: GENS.filter(g => g.lecture === n).length, m: METHODS.filter(m => m.lec.includes(n)).length });
  el.innerHTML = `
  <h2>Іспит</h2>
  <p class="lead">17 грудня о 8:30, аудиторія 008 БФК. Письмово, <b>обчислювальна техніка заборонена</b> — тренуйтеся рахувати на папері.</p>
  <div class="kpis"><div class="kpi"><b class="cd" id="cd">…</b><span>до початку іспиту</span></div>
    <div class="kpi"><b>30</b><span>максимальна оцінка</span></div></div>
  <div class="grid3">
    <a class="tc" href="#tests"><b>Частина 1. 10 тестових питань</b><small>по 1 балу · лише за матеріалами лекцій</small><span class="mine">${TESTS.length} питань у банку →</span></a>
    <a class="tc" href="#tasks"><b>Частина 2. 5 розрахункових задач</b><small>по 2 бали · як у домашніх завданнях</small><span class="mine">${GENS.length} типів задач, безліч варіантів →</span></a>
    <a class="tc" href="#theory"><b>Частина 3. 1 загальне питання</b><small>до 10 балів · розгорнута відповідь</small><span class="mine">${THEORY.length} питань з опорними конспектами →</span></a>
  </div>
  <div class="part"><h2>Як готуватися</h2></div>
  <ol class="md">
    <li>Прочитайте конспект у вкладці <a href="#lectures">«Теми»</a> і метод у <a href="#methods">«Методах»</a>.</li>
    <li>Пройдіть тести з цієї лекції — після кожної відповіді є пояснення з номером слайда.</li>
    <li>Розв'яжіть 2–3 варіанти розрахункової задачі на папері, потім відкрийте розв'язок і чесно позначте результат.</li>
    <li>Напишіть план відповіді на загальне питання і звірте з опорним конспектом.</li>
    <li>За день-два до іспиту — <a href="#exam">пробний іспит</a> на час.</li>
  </ol>
  <div class="part"><h2>Теми курсу</h2><span class="pill">тести · задачі · методи</span></div>
  <div class="shelf">${lecNums.map(n => { const c = perLec(n); const has = LECT.some(l => l.n === n);
    return `<a class="tc${has ? '' : ' none'}" href="#lectures/${n}"><small>Лекція ${n}</small><b>${esc(LN[n] || '')}</b>
      <small>${c.t} тестів · ${c.g} задач · ${c.m} методів</small></a>`; }).join('')}
  </div>
  <p class="lead">Позначення в задачах узгоджено з лекціями. Там, де слайд відрізняється від класичних підручників (таблиці Ціглера–Нікольса, дискретний ПІД, нотація матриці Гурвіца), у методі є примітка «розбіжність».</p>`;
  clearInterval(cdTimer);
  const tick = () => { const c = $('#cd'); if (!c) return clearInterval(cdTimer);
    let s = Math.max(0, Math.floor((EXAM_AT - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60);
    c.textContent = `${d} д ${String(h).padStart(2, '0')} год ${String(m).padStart(2, '0')} хв`; };
  tick(); cdTimer = setInterval(tick, 20000);
}

// ---------- ТЕСТИ ----------
function testCard(t, i, opts = {}) {
  const order = shuffle(t.o.map((x, k) => k));
  const d = document.createElement('article'); d.className = 'sheet';
  d.innerHTML = `<div class="qhead"><h3>${i + 1}. ${md(t.q).replace(/^<p>|<\/p>$/g, '')}</h3><span class="w">${opts.exam ? '1 бал' : 'Лекція ' + t.lec}</span></div>
    <div class="opts">${order.map((k, j) => `<button class="opt" data-k="${k}"><span class="l">${'абвгде'[j]})</span><span>${md(t.o[k]).replace(/^<p>|<\/p>$/g, '')}</span></button>`).join('')}</div>
    <div class="why" hidden></div>`;
  d.dataset.id = t.id;
  $$('.opt', d).forEach(b => b.onclick = () => {
    if (d.dataset.answered) return;
    const k = +b.dataset.k; d.dataset.answered = k === 0 ? 'ok' : 'bad';
    if (opts.exam) { $$('.opt', d).forEach(x => x.classList.toggle('sel', x === b)); b.style.borderColor = 'var(--blue)'; d.dataset.answered = ''; d.dataset.pick = k; return; }
    reveal(d, t, k);
    const r = S.tests[t.id] || { ok: 0, bad: 0 }; k === 0 ? r.ok++ : r.bad++; r.last = k === 0; r.at = Date.now(); S.tests[t.id] = r; save();
    opts.onAnswer && opts.onAnswer(k === 0);
  });
  return d;
}
function reveal(d, t, k) {
  $$('.opt', d).forEach(x => { x.disabled = true; const kk = +x.dataset.k; if (kk === 0) x.classList.add('good'); else if (kk === k) x.classList.add('bad'); });
  const w = $('.why', d); w.hidden = false;
  w.innerHTML = `<b>${k === 0 ? 'Правильно.' : k == null ? 'Без відповіді.' : 'Неправильно.'}</b> ${md(t.why).replace(/^<p>|<\/p>$/g, '')}`;
}
function vTests(el, args) {
  const lec = args[0] || 'all', mode = args[1] || 'rand';
  el.innerHTML = `<h2>Тести за лекціями</h2>
  <p class="lead">На іспиті — 10 питань по 1 балу, лише з лекцій. Варіанти відповідей перемішуються; після відповіді видно правильну і пояснення з номером слайда.</p>
  <div class="bar">
    <label>Лекція<select id="tl"><option value="all">Усі лекції</option>${lecNums.map(n => `<option value="${n}"${String(n) === lec ? ' selected' : ''}>${esc(lname(n))} (${TESTS.filter(t => t.lec === n).length})</option>`).join('')}</select></label>
    <div class="seg" role="group">
      <button data-m="rand" aria-pressed="${mode === 'rand'}">10 випадкових</button>
      <button data-m="all" aria-pressed="${mode === 'all'}">Усі по порядку</button>
      <button data-m="new" aria-pressed="${mode === 'new'}">Ще не бачені</button>
      <button data-m="mist" aria-pressed="${mode === 'mist'}">Мої помилки</button>
    </div>
    <button class="pri" id="tagain">Ще раз</button>
  </div>
  <p id="tscore" class="lead"></p><div class="list" id="tlist"></div>`;
  let pool = TESTS.filter(t => lec === 'all' || String(t.lec) === lec);
  if (mode === 'new') pool = pool.filter(t => !S.tests[t.id]);
  if (mode === 'mist') pool = pool.filter(t => S.tests[t.id] && S.tests[t.id].last === false);
  if (mode === 'rand') pool = shuffle(pool).slice(0, 10);
  if (mode === 'new') pool = shuffle(pool).slice(0, 10);
  let ok = 0, ans = 0;
  const sc = () => $('#tscore').textContent = pool.length ? `Відповіли: ${ans}/${pool.length} · правильно: ${ok}` : '';
  const L = $('#tlist');
  if (!pool.length) L.innerHTML = `<div class="empty">${mode === 'mist' ? 'Помилок немає — чудово!' : mode === 'new' ? 'Ви вже бачили всі питання цієї добірки.' : 'Немає питань.'}</div>`;
  pool.forEach((t, i) => L.append(testCard(t, i, { onAnswer: g => { ans++; if (g) ok++; sc(); } })));
  sc();
  $('#tl').onchange = e => { location.hash = `tests/${e.target.value}/${mode}`; };
  $$('.seg button', el).forEach(b => b.onclick = () => { location.hash = `tests/${$('#tl').value}/${b.dataset.m}`; });
  $('#tagain').onclick = () => vTests(el, [lec, mode]);
}

// ---------- РОЗРАХУНКОВІ ----------
function genOptions(sel) {
  return lecNums.filter(n => GENS.some(g => g.lecture === n)).map(n =>
    `<optgroup label="${esc(lname(n))}">${GENS.filter(g => g.lecture === n).map(g => `<option value="${g.id}"${g.id === sel ? ' selected' : ''}>${esc(g.title)}</option>`).join('')}</optgroup>`).join('');
}
function taskCard(id, seed, opts = {}) {
  const g = GBY[id]; const r = GEN.make(id, seed);
  const d = document.createElement('article'); d.className = 'sheet';
  const m = MBY[r.method];
  d.innerHTML = `<div class="qhead"><h3>${opts.num ? opts.num + '. ' : ''}${esc(r.title)}</h3><span class="w">${opts.exam ? '2 бали' : 'варіант ' + seed}</span></div>
    <div class="tags"><span class="tag">Лекція ${r.lecture}</span>${m ? `<a class="tag me" href="#methods/${m.id}">Метод: ${esc(m.title)}</a>` : ''}</div>
    <div class="md">${md(r.prompt)}</div>
    <div class="ans"><textarea rows="3" placeholder="Ваші проміжні результати (необов'язково) — розв'язуйте на папері"></textarea></div>
    <details class="key"${opts.open ? ' open' : ''}><summary>${opts.exam ? 'Розв\'язок (відкрийте після завершення)' : 'Покроковий розв\'язок'}</summary>
      <div class="keybody md"><ol>${r.steps.filter(Boolean).map(s => '<li>' + md(s) + '</li>').join('')}</ol>
      <p class="ans">Відповідь: ${md(r.answer).replace(/^<p>|<\/p>$/g, '')}</p></div></details>`;
  if (!opts.exam) {
    const sm = document.createElement('div'); sm.className = 'selfmark';
    sm.innerHTML = `<span class="lead" style="margin:0">Як вийшло?</span><button data-v="1">Розв'язав правильно</button><button data-v="0" class="red">Помилився</button>`;
    $$('button', sm).forEach(b => b.onclick = () => {
      const x = S.tasks[id] || { ok: 0, bad: 0 }; b.dataset.v === '1' ? x.ok++ : x.bad++; x.last = b.dataset.v === '1'; x.at = Date.now(); S.tasks[id] = x; save();
      $$('button', sm).forEach(y => { y.setAttribute('aria-pressed', y === b); y.disabled = true; }); toast('Записано');
    });
    d.append(sm);
  }
  return d;
}
function vTasks(el, args) {
  const id = GBY[args[0]] ? args[0] : GENS[0].id;
  const seed = Number.isFinite(+args[1]) && args[1] ? +args[1] : rint(1, 9999);
  setHash(`tasks/${id}/${seed}`);
  el.innerHTML = `<h2>Розрахункові задачі</h2>
  <p class="lead">На іспиті — 5 задач по 2 бали, подібних до домашніх. Числа підібрано так, щоб усе рахувалося вручну. Кожен тип перевірено незалежним розрахунком (numpy/scipy) на сотнях варіантів.</p>
  <div class="bar">
    <label class="grow">Тип задачі<select id="gs">${genOptions(id)}</select></label>
    <label>Варіант №<input id="gv" type="number" min="1" max="99999" value="${seed}" style="width:7em"></label>
    <button class="pri" id="gnew">Новий варіант</button>
    <button id="grand">Випадкова задача</button>
  </div><div class="list" id="glist"></div>`;
  $('#glist').append(taskCard(id, seed));
  $('#gs').onchange = e => { location.hash = `tasks/${e.target.value}/${rint(1, 9999)}`; };
  $('#gv').onchange = e => { location.hash = `tasks/${id}/${Math.max(1, +e.target.value | 0)}`; };
  $('#gnew').onclick = () => { location.hash = `tasks/${id}/${rint(1, 9999)}`; };
  $('#grand').onclick = () => { location.hash = `tasks/${GENS[rint(0, GENS.length - 1)].id}/${rint(1, 9999)}`; };
}

// ---------- ЗАГАЛЬНІ ПИТАННЯ ----------
const THEORY_TIP = `**Як набрати 10 балів.** Структура відповіді: означення й постановка → математика (формули, позначення) → алгоритм або методика по кроках → приклад з робототехніки → переваги, недоліки, порівняння → висновок. Додайте схему або графік, якщо доречно. Можна посилатися на рекомендовані книжки.`;
function theoryCard(q, opts = {}) {
  const d = document.createElement('article'); d.className = 'sheet'; d.id = q.id;
  d.innerHTML = `<div class="qhead"><h3>${opts.num ? opts.num + '. ' : ''}${esc(q.title)}</h3><span class="w">${opts.exam ? 'до 10 балів' : ''}</span></div>
    <div class="tags">${q.lec.map(n => `<a class="tag me" href="#lectures/${n}">Лекція ${n}</a>`).join('')}</div>
    <div class="ans"><textarea rows="5" placeholder="Напишіть план відповіді (тези), потім звірте з конспектом">${esc(S.theory[q.id] || '')}</textarea></div>
    <details class="key"><summary>Опорний конспект відповіді</summary><div class="keybody md">${md(q.plan)}</div></details>
    ${opts.exam || !q.slides ? '' : FULL
      ? `<details class="tslides"${opts.open ? ' open' : ''}><summary>Слайди лекції до питання (${q.slides.map(([n, a, b]) => `Л${n}, сл. ${a}–${b}`).join('; ')})</summary><div class="list"></div></details>`
      : `<p class="small">Слайди до питання: ${q.slides.map(([n, a, b]) => `лекція ${n}, слайди ${a}–${b}`).join('; ')}.</p>`}`;
  const ta = $('textarea', d); ta.oninput = () => { S.theory[q.id] = ta.value; save(); };
  const ts = $('.tslides', d);
  if (ts) {
    const fill = () => { if (ts.dataset.done) return; ts.dataset.done = 1;
      $('.list', ts).innerHTML = q.slides.map(([n, a, b]) => { const l = LECT.find(x => x.n === n); return l ? l.slides
        .filter(s => s.n >= a && s.n <= b && (s.text.some(t => !/^\d{1,2}$/.test(t)) || s.pics.length || (s.eqs || []).length))
        .map(s => slideHTML(l, s)).join('') : ''; }).join(''); };
    if (ts.open) fill(); ts.addEventListener('toggle', () => ts.open && fill());
    ts.onclick = e => { const im = e.target.closest('.pics img'); if (!im) return;
      const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${im.src}" alt="">`; z.onclick = () => z.remove(); document.body.append(z); };
  }
  return d;
}
function vTheory(el, args) {
  el.innerHTML = `<h2>Загальні питання</h2>
  <p class="lead">Одне питання на іспиті, до 10 балів. Для кожного — опорний конспект: що обов'язково згадати. Ваші плани зберігаються в цьому браузері.</p>
  <div class="note md" style="margin-bottom:18px">${md(THEORY_TIP)}</div>
  <div class="bar"><button class="pri" id="thr">Випадкове питання</button><button id="tha">Показати всі</button></div>
  <div class="list" id="thl"></div>`;
  const show = list => { const L = $('#thl'); L.innerHTML = ''; list.forEach((q, i) => L.append(theoryCard(q, { num: list.length > 1 ? i + 1 : 0, open: list.length === 1 }))); };
  const one = args[0] && THEORY.find(q => q.id === args[0]);
  show(one ? [one] : THEORY);
  $('#thr').onclick = () => { const q = THEORY[rint(0, THEORY.length - 1)]; setHash('theory/' + q.id); show([q]); };
  $('#tha').onclick = () => { setHash('theory'); show(THEORY); };
}

// ---------- МЕТОДИ ----------
const exHTML = (x, i, n) => `<section class="wex" ${i ? '' : 'id="mex"'}><h4>Приклад${n > 1 ? ' ' + (i + 1) : ''}. ${inl(x.t)}</h4>
  <div class="md">${md(x.q)}</div>
  <details class="key"><summary>Розв'язок крок за кроком</summary><div class="keybody md"><ol>${x.s.map(([h, t]) => `<li><b>${inl(h)}.</b>${md(t)}</li>`).join('')}</ol>
  <p><b>Відповідь.</b> ${inl(x.a)}</p><p><b>Перевірка.</b> ${inl(x.c)}</p></div></details>
  ${x.g && GBY[x.g] ? `<div class="acts"><a class="btn" href="#tasks/${x.g}/${rint(1, 9999)}">Розв'язати схожу з іншими числами →</a></div>` : ''}</section>`;
const inl = s => md(s).replace(/^<p>|<\/p>$/g, '');
function vMethods(el, args) {
  const m = MBY[args[0]] || METHODS[0], ex = (window.METHOD_EX || {})[m.id] || [];
  el.innerHTML = `<h2>Методи обчислень і принципи</h2>
  <p class="lead">Як розв'язувати кожен тип задачі вручну: формули, кроки, приклади, типові помилки.</p>
  <div class="two"><nav class="toc">${METHODS.map(x => `<a href="#methods/${x.id}"${x === m ? ' style="background:var(--soft);font-weight:600"' : ''}>${esc(x.title)}</a>`).join('')}</nav>
  <article class="sheet"><div class="qhead"><h3>${esc(m.title)}</h3><span class="w">${m.lec.map(n => 'Л' + n).join(', ')}</span></div>
    <div class="tags">${m.lec.map(n => `<a class="tag me" href="#lectures/${n}">${esc(lname(n))}</a>`).join('')}</div>
    ${ex.length ? `<div class="acts"><button type="button" class="ghost" id="goex">До ${ex.length > 1 ? 'прикладів' : 'прикладу'} ↓</button></div>` : ''}
    <div class="md">${md(m.body)}</div>
    ${ex.length ? `<div class="part"><h3>${ex.length > 1 ? 'Приклади' : 'Приклад'} з розв'язком</h3></div><p class="lead">Спершу спробуйте розв'язати на папері, потім відкрийте розв'язок і звірте кожен крок.</p>${ex.map((x, i) => exHTML(x, i, ex.length)).join('')}` : ''}
    ${m.gens.length ? `<div class="part"><h3>Потренуватися</h3></div><div class="acts">${m.gens.filter(g => GBY[g]).map(g => `<a class="btn" href="#tasks/${g}/${rint(1, 9999)}">${esc(GBY[g].title)} →</a>`).join('')}</div>` : ''}
    <div class="acts" style="margin-top:10px">${m.lec.map(n => `<a class="btn" href="#tests/${n}/all">Тести лекції ${n} →</a>`).join('')}</div>
  </article></div>`;
  const fit = () => $$('article .katex', el).forEach(k => { if (!k.closest('.katex-display,.scroll') && k.getBoundingClientRect().width > k.parentElement.clientWidth && k.parentElement.clientWidth) k.classList.add('kw'); });
  fit(); document.fonts && document.fonts.ready.then(fit); $$('.wex details', el).forEach(d => d.ontoggle = fit);
  const ge = $('#goex'); if (ge) ge.onclick = () => $('#mex').scrollIntoView({ behavior: 'smooth' });
  window.scrollTo(0, 0);
}

// ---------- ЛЕКЦІЇ ----------
const LIMG = n => `lectures/L${String(n).padStart(2, '0')}/`;
const origImg = (l, s, e) => `<img class="eq" loading="lazy" onload="this.style.width=Math.round(this.naturalWidth/2.3)+'px'" src="${LIMG(l.n) + e.i}" alt="Формула слайда ${s.n}">`;
function eqHTML(l, s, e) {
  if (e.t && window.katex) {
    try { return `<div class="eqx">${katex.renderToString((/\\begin\{/.test(e.t) ? '\\def\\arraystretch{1.35}' : '') + e.t, { displayMode: true, throwOnError: true, strict: false })}</div>`; }
    catch (err) { console.warn('KaTeX', l.n, s.n, err.message); }
  }
  return e.i ? origImg(l, s, e) : '';
}
function slideHTML(l, s, hl) {
  const mark = t => { let h = esc(t); if (hl) { const re = new RegExp('(' + hl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); h = h.replace(re, '<mark>$1</mark>'); } return h; };
  const text = s.text.filter((t, i) => !(i > 0 && /^\d{1,2}$/.test(t)));
  const hw = s.text.some(t => /домашн/i.test(t));
  return `<article class="sheet slide" id="L${l.n}s${s.n}"><div class="qhead"><span class="sn">Лекція ${l.n} · слайд ${s.n}</span>
    <span>${hw ? '<span class="tag dr">домашнє завдання</span> ' : ''}${s.neq ? `<span class="tag">${s.neq} ${plural(s.neq, 'формула', 'формули', 'формул')}</span>` : ''}</span></div>
    <div class="stx">${text.map((t, i) => `<p${i === 0 ? ' class="h"' : ''}>${mark(t)}</p>`).join('')}</div>
    ${(s.eqs || []).length ? `<div class="eqs">${s.eqs.map(e => eqHTML(l, s, e)).join('')}</div>
      ${s.eqs.some(e => e.t && e.i) ? `<details class="orig"><summary>Оригінал формул (картинка зі слайда)</summary>${s.eqs.filter(e => e.i).map(e => origImg(l, s, e)).join('')}</details>` : ''}` : ''}
    ${s.pics.length ? `<div class="pics">${s.pics.map(p => `<img loading="lazy" src="${LIMG(l.n) + p}" alt="Рисунок слайда ${s.n}">`).join('')}</div>` : ''}
  </article>`;
}
function vLectures(el, args) {
  const q = (args[0] === 'search' ? args[1] : '') || '';
  const l = LECT.find(x => String(x.n) === args[0]) || (q ? null : LECT[0]);
  const secs = l ? noteSections(l.n) : [];
  el.innerHTML = `<h2>Теми</h2>
  <p class="lead">Докладний конспект кожної лекції: ключове, нюанси, типові помилки, приклади з числами й короткий підсумок.${FULL ? ' Слайди з формулами — наприкінці кожної теми.' : ''}</p>
  <div class="sbar"><input id="ls" class="grow" type="search" placeholder="Пошук, напр. «Гурвіц», «Брайсон», «RRT»" value="${esc(q)}"></div>
  <div class="two lec"><nav class="toc" aria-label="Теми">${LECT.map(x => `<a href="#lectures/${x.n}"${x === l ? ' aria-current="page"' : ''}><b>${x.n}</b> ${esc(x.title)}</a>${x === l ? `<div class="sub-toc">${secs.map((s, i) => `<button type="button" data-go="n${i + 1}">${esc(s.plain)}</button>`).join('')}</div>` : ''}`).join('')}</nav>
  <div id="lmain"></div></div>`;
  const M = $('#lmain');
  const openSlides = () => { const d = $('#slidesbox'); if (d && !d.dataset.done) { d.dataset.done = 1; $('.list', d).innerHTML = l.slides.map(s => slideHTML(l, s)).join(''); } if (d) d.open = true; };
  if (q) {
    const ql = q.toLowerCase(); const hits = [], nh = [];
    LECT.forEach(x => noteSections(x.n).forEach((s, i) => { if ((s.plain + ' ' + s.body).toLowerCase().includes(ql)) nh.push([x, s, i + 1]); }));
    LECT.forEach(x => x.slides.forEach(s => { if (s.text.some(t => t.toLowerCase().includes(ql))) hits.push([x, s]); }));
    M.innerHTML = `<div class="part" style="margin-top:0"><h2>У конспектах: ${nh.length}</h2></div>
      <div class="nhits">${nh.map(([x, s, i]) => `<a href="#lectures/${x.n}/n${i}"><small>Тема ${x.n}. ${esc(x.title)}</small><b>${esc(s.plain)}</b></a>`).join('') || '<p class="lead">Нічого не знайдено.</p>'}</div>
      ${FULL ? `<div class="part"><h2>У слайдах: ${hits.length}</h2></div>${hits.length > 60 ? '<p class="lead">Показано перші 60.</p>' : ''}<div class="list">${hits.slice(0, 60).map(([x, s]) => slideHTML(x, s, q)).join('')}</div>` : ''}`;
  } else if (l) {
    const meth = METHODS.filter(m => m.lec.includes(l.n)), gens = GENS.filter(g => g.lecture === l.n), th = THEORY.filter(t => t.lec.includes(l.n));
    const k = LECT.indexOf(l), prev = LECT[k - 1], next = LECT[k + 1];
    M.innerHTML = `<header class="lhero"><div><h3>${l.n}. ${esc(l.title)}</h3>
        <p>${secs.length} ${plural(secs.length, 'розділ', 'розділи', 'розділів')} · приблизно ${noteMinutes(l.n)} хв читання</p></div></header>
      <div class="nfilter" role="group" aria-label="Що показувати"><button type="button" data-f="" aria-pressed="true">Увесь конспект</button>${NOTE_FILTERS.filter(([f]) => NOTES[l.n].includes('\n:::' + f)).map(([f, t]) => `<button type="button" data-f="${f}" aria-pressed="false">${t}</button>`).join('')}</div>
      <div class="notes md">${notesHTML(l.n, FULL)}</div>
      <section class="lprac"><h3>Закріпити тему</h3><div class="acts">
        <a class="btn" href="#tests/${l.n}/all">Тести (${TESTS.filter(t => t.lec === l.n).length}) →</a>
        ${gens.map(g => `<a class="btn" href="#tasks/${g.id}/${rint(1, 9999)}">Задача: ${esc(g.title)}</a>`).join('')}
        ${meth.map(m => `<a class="btn" href="#methods/${m.id}">Метод: ${esc(m.title)}</a>`).join('')}
        ${th.map(t => `<a class="btn" href="#theory/${t.id}">Питання: ${esc(t.title)}</a>`).join('')}
      </div></section>
      ${FULL ? `<details id="slidesbox"><summary>Слайди лекції (${l.slides.length})</summary>
        <div class="sbar"><label class="pill"><input type="checkbox" id="lf"> лише слайди з формулами</label><a class="btn" href="${LECT_DIR + encodeURIComponent(l.file)}" download>Оригінал .pptx</a></div><div class="list" id="slides"></div></details>` : ''}
      <nav class="lnav">${prev ? `<a class="btn" href="#lectures/${prev.n}">← ${prev.n}. ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="btn" href="#lectures/${next.n}">${next.n}. ${esc(next.title)} →</a>` : ''}</nav>`;
    const sb = $('#slidesbox');
    if (sb) sb.ontoggle = () => { if (sb.open) openSlides(); };
    const lf = $('#lf'); if (lf) lf.onchange = () => $$('#slides .slide').forEach(a => { a.hidden = lf.checked && !$('.eqs', a); });
    $$('.nfilter button', M).forEach(b => b.onclick = () => {
      const f = b.dataset.f; $$('.nfilter button', M).forEach(x => x.setAttribute('aria-pressed', x === b));
      $$('.nsec', M).forEach(s => { let any = false;
        $$(':scope > *', s).forEach(c => { if (c.tagName === 'H3') return; c.hidden = !!f && !c.classList.contains('co-' + f); if (!c.hidden) any = true; });
        s.hidden = !any; });
    });
    if (args[1]) {
      if (/^n\d+$/.test(args[1])) { const t = document.getElementById(args[1]); t && t.scrollIntoView(); }
      else if (sb) { openSlides(); const t = document.getElementById(`L${l.n}s${args[1]}`); t && t.scrollIntoView(); }
    }
    const fit = () => $$('.notes .katex', M).forEach(x => { if (!x.closest('.katex-display,.scroll') && x.getBoundingClientRect().width > x.parentElement.clientWidth) x.classList.add('kw'); });
    fit(); document.fonts && document.fonts.ready.then(fit);
    const tn = $('.toc', el), cur = $('a[aria-current]', tn); if (tn.scrollWidth > tn.clientWidth) tn.scrollLeft = cur.offsetLeft - tn.offsetLeft - 8;
    const links = $$('.sub-toc button', el);
    links.forEach(b => b.onclick = () => { const a = $('.nfilter button', M); if (a.getAttribute('aria-pressed') !== 'true') a.click(); document.getElementById(b.dataset.go).scrollIntoView({ behavior: 'smooth' }); });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(b => b.toggleAttribute('data-on', b.dataset.go === e.target.id)); }), { rootMargin: '-10% 0px -75% 0px' });
      $$('.nsec', M).forEach(s => io.observe(s));
    }
  }
  let tm; $('#ls').oninput = e => { clearTimeout(tm); tm = setTimeout(() => {
    const v = e.target.value.trim(); setHash(v ? 'lectures/search/' + encodeURIComponent(v) : 'lectures/' + (l ? l.n : LECT[0].n));
    vLectures(el, v ? ['search', v] : [String(l ? l.n : LECT[0].n)]); const i = $('#ls'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 350); };
  M.onclick = e => { const im = e.target.closest('.pics img'); if (!im) return;
    const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${im.src}" alt="">`; z.onclick = () => z.remove(); document.body.append(z); };
}

// ---------- ПРОБНИЙ ІСПИТ ----------
function newExam(mins) {
  // 10 тестів з різних лекцій (наскільки можливо)
  const byL = {}; shuffle(TESTS).forEach(t => (byL[t.lec] = byL[t.lec] || []).push(t));
  const tests = []; let ls = shuffle(Object.keys(byL));
  while (tests.length < 10) { for (const k of ls) { if (tests.length < 10 && byL[k].length) tests.push(byL[k].pop().id); } ls = shuffle(ls); }
  // 5 задач з різних лекцій
  const gl = {}; shuffle(GENS).forEach(g => (gl[g.lecture] = gl[g.lecture] || []).push(g.id));
  const tasks = shuffle(Object.keys(gl)).slice(0, 5).map(k => ({ id: gl[k][0], seed: rint(1, 9999) }));
  return { started: Date.now(), mins, tests, picks: {}, tasks, tscore: {}, theory: THEORY[rint(0, THEORY.length - 1)].id, thscore: 0, done: false };
}
let exTimer;
function vExam(el) {
  clearInterval(exTimer);
  const E = S.cur;
  if (!E) {
    el.innerHTML = `<h2>Пробний іспит</h2>
    <p class="lead">Білет як на іспиті: 10 тестів (по 1 балу), 5 розрахункових задач (по 2 бали) і одне загальне питання (до 10 балів) — разом 30. Розв'язуйте на папері, без калькулятора. Тести перевіряються автоматично, задачі й загальне питання ви оцінюєте самі за розв'язком і конспектом.</p>
    <div class="bar"><label>Тривалість, хв<input id="em" type="number" min="10" max="300" value="120" style="width:6em"></label><button class="pri" id="es">Почати</button></div>
    <p class="lead">Тривалість справжнього іспиту в оголошенні не вказано — уточніть у викладача.</p>
    ${S.exams.length ? `<div class="part"><h2>Попередні спроби</h2></div><ul class="log">${S.exams.slice().reverse().map(x => `<li><span>${new Date(x.at).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' })}</span><span>тести ${x.t}/10 · задачі ${fmt(x.c)}/10 · питання ${x.q}/10 · <b>${fmt(x.total)}/30</b></span></li>`).join('')}</ul>` : ''}`;
    $('#es').onclick = () => { S.cur = newExam(Math.max(10, +$('#em').value || 120)); save(); vExam(el); };
    return;
  }
  el.innerHTML = `<div class="part" style="margin-top:0"><h2>Пробний іспит</h2><span class="timer" id="et"></span></div>
    <div class="pr"><div>
      <div class="part"><h2>Частина 1. Тести</h2><span class="pill">10 × 1 бал</span></div><div class="list" id="ex1"></div>
      <div class="part"><h2>Частина 2. Розрахункові задачі</h2><span class="pill">5 × 2 бали</span></div><div class="list" id="ex2"></div>
      <div class="part"><h2>Частина 3. Загальне питання</h2><span class="pill">до 10 балів</span></div><div class="list" id="ex3"></div>
    </div><aside class="panel" id="ep"></aside></div>`;
  E.tests.forEach((id, i) => {
    const t = TBY[id]; const c = testCard(t, i, { exam: true }); $('#ex1').append(c);
    if (E.picks[id] != null) { const b = $(`.opt[data-k="${E.picks[id]}"]`, c); b && (b.style.borderColor = 'var(--blue)'); }
    if (E.done) reveal(c, t, E.picks[id]);
    else $$('.opt', c).forEach(b => b.addEventListener('click', () => { E.picks[id] = +b.dataset.k; $$('.opt', c).forEach(x => x.style.borderColor = x === b ? 'var(--blue)' : ''); save(); }));
  });
  E.tasks.forEach((x, i) => {
    const c = taskCard(x.id, x.seed, { exam: true, num: i + 1 }); $('#ex2').append(c);
    const key = $('details.key', c);
    if (!E.done) key.hidden = true;
    else {
      const sm = document.createElement('div'); sm.className = 'selfmark';
      sm.innerHTML = `<span>Ваш бал:</span>` + [0, 0.5, 1, 1.5, 2].map(v => `<button data-v="${v}" aria-pressed="${E.tscore[i] === v}">${fmt(v)}</button>`).join('');
      $$('button', sm).forEach(b => b.onclick = () => { E.tscore[i] = +b.dataset.v; $$('button', sm).forEach(y => y.setAttribute('aria-pressed', y === b)); save(); panel(); });
      c.append(sm);
    }
  });
  const th = THEORY.find(q => q.id === E.theory); const tc = theoryCard(th, { exam: true }); $('#ex3').append(tc);
  if (!E.done) $('details.key', tc).hidden = true;
  else {
    const sm = document.createElement('div'); sm.className = 'selfmark';
    sm.innerHTML = `<label>Ваш бал за конспектом <select id="ths">${[...Array(11).keys()].map(v => `<option${E.thscore === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`;
    tc.append(sm); $('#ths').onchange = e => { E.thscore = +e.target.value; save(); panel(); };
  }
  function score() {
    const t = E.tests.filter(id => E.picks[id] === 0).length;
    const c = Object.values(E.tscore).reduce((a, b) => a + b, 0);
    return { t, c, q: E.thscore, total: t + c + E.thscore };
  }
  function panel() {
    const s = score();
    $('#ep').innerHTML = E.done
      ? `<b>Результат</b><div class="score">${fmt(s.total)}<small style="font-size:18px">/30</small></div>
         <div>Тести: ${s.t}/10<br>Задачі: ${fmt(s.c)}/10 ${Object.keys(E.tscore).length < 5 ? '<small>(оцініть усі)</small>' : ''}<br>Питання: ${s.q}/10</div>
         <button class="pri" id="esave">Зберегти і закінчити</button><button class="ghost" id="ecancel">Скасувати без збереження</button>`
      : `<b>Відповіли на тести: ${Object.keys(E.picks).length}/10</b><p style="margin:0;font-size:15px">Розв'язки задач і конспект питання з'являться після завершення.</p>
         <button class="pri" id="efin">Завершити й перевірити</button><button class="ghost" id="ecancel">Скасувати спробу</button>`;
    $('#efin') && ($('#efin').onclick = () => { if (Object.keys(E.picks).length < 10 && !confirm('Не на всі тести є відповідь. Завершити?')) return; E.done = true; E.ended = Date.now(); save(); vExam(el); window.scrollTo(0, 0); });
    $('#esave') && ($('#esave').onclick = () => { const x = score(); S.exams.push({ at: E.started, ...x }); E.tests.forEach(id => { const r = S.tests[id] || { ok: 0, bad: 0 }; E.picks[id] === 0 ? r.ok++ : r.bad++; r.last = E.picks[id] === 0; r.at = Date.now(); S.tests[id] = r; });
      E.tasks.forEach((x2, i) => { if (E.tscore[i] == null) return; const r = S.tasks[x2.id] || { ok: 0, bad: 0 }; E.tscore[i] >= 1.5 ? r.ok++ : r.bad++; r.last = E.tscore[i] >= 1.5; S.tasks[x2.id] = r; });
      delete S.cur; save(); toast('Результат збережено'); vExam(el); });
    $('#ecancel').onclick = () => { if (!confirm('Скасувати цю спробу?')) return; delete S.cur; save(); vExam(el); };
  }
  panel();
  const tick = () => { const t = $('#et'); if (!t) return clearInterval(exTimer);
    if (E.done) { t.textContent = 'завершено за ' + Math.round(((E.ended || Date.now()) - E.started) / 60000) + ' хв'; return clearInterval(exTimer); }
    const left = Math.round((E.started + E.mins * 60000 - Date.now()) / 1000);
    const a = Math.abs(left); t.textContent = (left < 0 ? 'час минув −' : 'лишилось ') + Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
    t.classList.toggle('low', left < 600); };
  tick(); exTimer = setInterval(tick, 1000);
}

// ---------- МОЇ ПОМИЛКИ ----------
function vMistakes(el) {
  const wrong = TESTS.filter(t => S.tests[t.id] && S.tests[t.id].last === false);
  const tw = Object.entries(S.tasks).filter(([, r]) => r.last === false);
  let ok = 0, all = 0; Object.values(S.tests).forEach(r => { ok += r.ok; all += r.ok + r.bad; });
  const rows = lecNums.map(n => { let o = 0, b = 0; TESTS.filter(t => t.lec === n).forEach(t => { const r = S.tests[t.id]; if (r) { o += r.ok; b += r.bad; } }); return { n, o, b }; }).filter(r => r.o + r.b);
  el.innerHTML = `<h2>Мої помилки</h2>
  <p class="private">Прогрес зберігається лише в цьому браузері.</p>
  <div class="kpis"><div class="kpi"><b>${Object.keys(S.tests).length}</b><span>різних тестів пройдено</span></div>
    <div class="kpi"><b>${all ? Math.round(100 * ok / all) + '%' : '—'}</b><span>правильних відповідей</span></div>
    <div class="kpi"><b>${wrong.length}</b><span>тестів з помилкою (остання спроба)</span></div>
    <div class="kpi"><b>${tw.length}</b><span>типів задач, де помилялися</span></div></div>
  <div class="mgrid"><div>
    <h3 style="margin-bottom:10px">Тести за лекціями</h3>
    ${rows.length ? `<div class="rows">${rows.map(r => `<div class="rw"><span class="nm"><a href="#tests/${r.n}/mist">${esc(lname(r.n))}</a></span><span class="v">${r.b} ${plural(r.b, 'помилка', 'помилки', 'помилок')} / ${r.o + r.b}</span><div class="track"><i style="width:${100 * r.b / (r.o + r.b)}%"></i></div></div>`).join('')}</div>` : '<div class="empty">Ще немає відповідей. Почніть із вкладки «Тести».</div>'}
    ${wrong.length ? `<div class="acts" style="margin-top:14px"><a class="btn pri" href="#tests/all/mist" style="background:var(--blue);color:var(--blueInk)">Повторити помилкові тести (${wrong.length})</a></div>` : ''}
  </div><div>
    <h3 style="margin-bottom:10px">Задачі, де помилялися</h3>
    ${tw.length ? `<div class="rows">${tw.map(([id, r]) => GBY[id] ? `<div class="note"><b>${esc(GBY[id].title)}</b><p>правильно ${r.ok} · помилок ${r.bad} · <a href="#tasks/${id}/${rint(1, 9999)}">новий варіант →</a> · <a href="#methods/${GBY[id].method}">метод</a></p></div>` : '').join('')}</div>` : '<div class="empty">Немає позначених помилок.</div>'}
    <div class="acts" style="margin-top:20px"><button class="red" id="mreset">Скинути весь прогрес</button></div>
  </div></div>`;
  $('#mreset').onclick = () => { if (!confirm('Видалити весь прогрес у цьому браузері?')) return; S = { tests: {}, tasks: {}, exams: [], theory: {} }; save(); vMistakes(el); };
}

const VIEWS = { home: vHome, tests: vTests, tasks: vTasks, theory: vTheory, methods: vMethods, lectures: vLectures, exam: vExam, mistakes: vMistakes };
function init() { stats(); go(); }
// Копіювання: KaTeX містить формулу двічі (MathML і HTML), тому в буфер кладемо її LaTeX-запис
document.addEventListener('copy', e => {
  const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return;
  const r = sel.getRangeAt(0), up = n => (n.nodeType === 1 ? n : n.parentElement).closest('.katex');
  const a = up(r.startContainer), b = up(r.endContainer);
  if (a) r.setStartBefore(a); if (b) r.setEndAfter(b);
  const box = document.createElement('div'); box.append(r.cloneContents());
  const ks = box.querySelectorAll('.katex'); if (!ks.length) return;
  ks.forEach(x => { const t = x.querySelector('annotation'), d = x.closest('.katex-display') ? '$$' : '$'; if (t) x.replaceWith(d + t.textContent.trim() + d); });
  box.style.cssText = 'position:fixed;left:-9999px;top:0;white-space:normal'; document.body.append(box);
  e.clipboardData.setData('text/plain', box.innerText); box.remove(); e.preventDefault();
});
window.addEventListener('hashchange', go);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
