/* Покрокова анімація A* на сітці: елемент <astar-demo>. У Markdown: рядок «!astar».
   Вартості зберігаються в десятих частках (10 і 14), щоб не накопичувати похибку. */
(function () {
  const MAP = ['.......', '.#....#', 'S.#...G', '..#....', '.......'];
  const R = MAP.length, C = MAP[0].length, K = 62;
  const at = ch => { const r = MAP.findIndex(l => l.includes(ch)); return r * C + MAP[r].indexOf(ch); };
  const free = (r, c) => r >= 0 && c >= 0 && r < R && c < C && MAP[r][c] !== '#';
  const S = at('S'), G = at('G');
  const name = v => 'ABCDEFG'[v % C] + (1 + Math.floor(v / C));
  const num = x => (x / 10).toFixed(1).replace('.0', '').replace('.', ',');
  const H = v => { const dx = Math.abs(v % C - G % C), dy = Math.abs(Math.floor(v / C) - Math.floor(G / C)); return 14 * Math.min(dx, dy) + 10 * Math.abs(dx - dy); };

  function near(v) {
    const r = Math.floor(v / C), c = v % C, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if ((!dr && !dc) || !free(r + dr, c + dc)) continue;
      if (dr && dc && (!free(r + dr, c) || !free(r, c + dc))) continue; // не зрізаємо кут перешкоди
      out.push([(r + dr) * C + c + dc, dr && dc ? 14 : 10]);
    }
    return out;
  }

  // Усі кадри пошуку. zero = true — алгоритм Дейкстри (h = 0)
  function run(zero) {
    const h = v => zero ? 0 : H(v), g = { [S]: 0 }, par = {}, open = new Set([S]), closed = new Set(), frames = [];
    const snap = (stage, text, x = {}) => frames.push({ stage, text, g: { ...g }, par: { ...par }, open: [...open], closed: [...closed], cur: null, fresh: [], path: [], ...x });
    const f = v => g[v] + h(v);
    snap(1, `В open list лише старт ${name(S)}: g = 0, h = ${num(h(S))}, f = ${num(f(S))}.`);
    while (open.size) {
      const cur = [...open].sort((a, b) => f(a) - f(b) || h(a) - h(b) || a - b)[0];
      const ties = [...open].filter(v => f(v) === f(cur)).length;
      open.delete(cur); closed.add(cur);
      snap(2, `Найменше f в open list має ${name(cur)}: f = ${num(f(cur))}${ties > 1 ? (zero ? ' (таких кілька, беремо першу)' : ' (таких кілька, беремо ту, де менше h)') : ''}. Переносимо її в closed list.`, { cur });
      if (cur === G) {
        const p = [G]; while (p[0] !== S) p.unshift(par[p[0]]);
        for (let i = p.length - 2; i >= 0; i--) snap(4, i ? `Ціль досягнуто. Ідемо назад по батьках: ${p.slice(i).reverse().map(name).join(' → ')}.` : `Шлях: ${p.map(name).join(' → ')}. Вартість ${num(g[G])}, розглянуто вершин: ${closed.size}.`, { path: p.slice(i) });
        return { frames, path: p, cost: g[G], seen: closed.size };
      }
      const add = [], upd = [], same = [];
      for (const [v, w] of near(cur)) {
        if (closed.has(v)) continue;
        const was = g[v], ng = g[cur] + w;
        if (was === undefined || ng < was) { g[v] = ng; par[v] = cur; open.add(v); was === undefined ? add.push(v) : upd.push([v, was]); }
        else same.push(v);
      }
      const t = [];
      if (add.length) t.push('Додаємо в open list: ' + add.map(v => `${name(v)} (f = ${num(g[v])} + ${num(h(v))} = ${num(f(v))})`).join(', ') + '.');
      if (upd.length) t.push('Знайдено дешевший шлях: ' + upd.map(([v, o]) => `${name(v)}: g було ${num(o)}, стало ${num(g[v])}, батько тепер ${name(cur)}`).join('; ') + '.');
      if (same.length) t.push(`Для ${same.map(name).join(', ')} шлях через ${name(cur)} не дешевший, нічого не змінюємо.`);
      if (!t.length) t.push(`У ${name(cur)} немає нових сусідів. Це глухий кут.`);
      snap(3, t.join(' '), { cur, fresh: [...add, ...upd.map(u => u[0])] });
    }
    return { frames, path: [], cost: null, seen: closed.size };
  }

  if (typeof module !== 'undefined') { module.exports = { run, near, S, G, MAP }; return; }

  const CSS = `
astar-demo{display:block;margin:16px 0 20px;max-width:640px;color:var(--ink)}
astar-demo svg{display:block;width:100%;height:auto}
astar-demo .c{fill:var(--paper);stroke:var(--line);stroke-width:1}
astar-demo .wall{fill:var(--mute)}
astar-demo .open{fill:var(--blue);fill-opacity:.13}
astar-demo .closed{fill:var(--ink);fill-opacity:.12}
astar-demo .cur{fill:none;stroke:var(--red);stroke-width:3.5}
astar-demo .new{fill:none;stroke:var(--blue);stroke-width:2.5;stroke-dasharray:5 3}
astar-demo .par{stroke:var(--mute);stroke-width:1.6;fill:none}
astar-demo .way{stroke:var(--blue);stroke-width:6;fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.55}
astar-demo text{font-family:"IBM Plex Sans",system-ui,sans-serif;fill:var(--ink);text-anchor:middle}
astar-demo .f{font-size:17px;font-weight:700}
astar-demo .gh,astar-demo .ax{font-size:11.5px;fill:var(--mute)}
astar-demo .sg{font-size:12px;font-weight:700;fill:var(--red)}
astar-demo .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
astar-demo .row button{font:600 14px/1.2 "IBM Plex Sans",system-ui,sans-serif;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:8px;padding:9px 13px;cursor:pointer}
astar-demo .row button[aria-pressed=true],astar-demo .row .go{border-color:var(--blue);color:var(--blue)}
astar-demo .row button:disabled{opacity:.4;cursor:default}
astar-demo .say{min-height:6.2em;font-size:15.5px;line-height:1.5}
astar-demo .say b{display:block}
astar-demo .ol{font-size:14px;line-height:1.5;color:var(--mute);min-height:3em}
astar-demo .key{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--mute)}
astar-demo .key i{display:inline-block;width:13px;height:13px;border-radius:3px;margin-right:6px;vertical-align:-2px;box-sizing:border-box}`;
  const STAGE = { 1: 'Початок', 2: 'Вибір вершини', 3: 'Оцінка сусідів', 4: 'Відновлення шляху' };

  class AStarDemo extends HTMLElement {
    connectedCallback() {
      if (!document.getElementById('astar-css')) { const s = document.createElement('style'); s.id = 'astar-css'; s.textContent = CSS; document.head.append(s); }
      this.runs = [run(false), run(true)]; this.mode = 0; this.i = 0;
      this.innerHTML = `<div class="row"><button data-m="0">A*</button><button data-m="1">Дейкстра (h = 0)</button></div>
<div class="pic"></div>
<div class="row"><button class="go" data-a="play"></button><button data-a="prev">Назад</button><button data-a="next">Крок</button><button data-a="zero">Спочатку</button><span class="gh n"></span></div>
<div class="say" aria-live="polite"></div><div class="ol"></div>
<div class="key"><span><i style="background:var(--blue);opacity:.3"></i>open list</span><span><i style="background:var(--ink);opacity:.2"></i>closed list</span><span><i style="border:3px solid var(--red)"></i>поточна вершина</span><span><i style="border:2px dashed var(--blue)"></i>щойно оцінена</span><span>риска веде до батька</span></div>`;
      this.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        const n = this.runs[this.mode].frames.length - 1, a = b.dataset.a;
        if (b.dataset.m) { this.stop(); this.mode = +b.dataset.m; this.i = 0; }
        else if (a === 'play') { if (this.t) this.stop(); else { if (this.i === n) this.i = 0; this.t = setInterval(() => { if (this.i < this.runs[this.mode].frames.length - 1) this.i++; if (this.i === this.runs[this.mode].frames.length - 1) this.stop(); this.draw(); }, 1900); } }
        else { this.stop(); this.i = a === 'zero' ? 0 : Math.max(0, Math.min(n, this.i + (a === 'next' ? 1 : -1))); }
        this.draw();
      };
      this.draw();
    }
    disconnectedCallback() { this.stop(); }
    stop() { clearInterval(this.t); this.t = null; }
    draw() {
      const q = this.runs[this.mode], F = q.frames[this.i], h = v => this.mode ? 0 : H(v), f = v => F.g[v] + h(v), o = 20;
      const X = v => o + v % C * K, Y = v => o + Math.floor(v / C) * K, mid = v => `${X(v) + K / 2} ${Y(v) + K / 2}`;
      let a = '', b = '', t = '';
      for (let v = 0; v < R * C; v++) {
        const wall = MAP[Math.floor(v / C)][v % C] === '#', box = k => `<rect class="${k}" x="${X(v)}" y="${Y(v)}" width="${K}" height="${K}"/>`, inner = k => `<rect class="${k}" x="${X(v) + 3}" y="${Y(v) + 3}" width="${K - 6}" height="${K - 6}" rx="4"/>`;
        a += box(wall ? 'c wall' : 'c');
        if (F.open.includes(v)) a += box('open'); if (F.closed.includes(v)) a += box('closed');
        if (F.fresh.includes(v)) b += inner('new'); if (F.cur === v) b += inner('cur');
        if (v === S || v === G) t += `<text class="sg" x="${X(v) + 11}" y="${Y(v) + 16}">${v === S ? 'S' : 'G'}</text>`;
        if (F.g[v] !== undefined) t += `<text class="f" x="${X(v) + K / 2}" y="${Y(v) + 33}">${num(f(v))}</text><text class="gh" x="${X(v) + K / 2}" y="${Y(v) + 50}">${num(F.g[v])}+${num(h(v))}</text>`;
        if (F.par[v] !== undefined) { // коротка риска від краю клітинки до батька
          const p = F.par[v], dx = Math.sign(p % C - v % C), dy = Math.sign(Math.floor(p / C) - Math.floor(v / C)), x = X(v) + K / 2 + dx * K / 2, y = Y(v) + K / 2 + dy * K / 2;
          b += `<path class="par" d="M${x - dx * 8} ${y - dy * 8}L${x + dx * 5} ${y + dy * 5}"/>`;
        }
      }
      for (let c = 0; c < C; c++) t += `<text class="ax" x="${o + c * K + K / 2}" y="14">${'ABCDEFG'[c]}</text>`;
      for (let r = 0; r < R; r++) t += `<text class="ax" x="9" y="${o + r * K + K / 2 + 4}">${r + 1}</text>`;
      const way = F.path.length > 1 ? `<path class="way" d="M${F.path.map(mid).join('L')}"/>` : '';
      this.querySelector('.pic').innerHTML = `<svg viewBox="0 0 ${o + C * K + 2} ${o + R * K + 2}" role="img" aria-label="Сітка A*, кадр ${this.i + 1}">${a}${way}${b}${t}</svg>`;
      this.querySelector('.say').innerHTML = `<b>${STAGE[F.stage]}</b>${F.text}`;
      const L = [...F.open].sort((x, y) => f(x) - f(y) || h(x) - h(y) || x - y);
      this.querySelector('.ol').textContent = 'Open list за зростанням f: ' + (L.length ? L.map(v => `${name(v)} ${num(f(v))}`).join(', ') : 'порожній') + '.';
      this.querySelector('.n').textContent = `${this.i + 1} / ${q.frames.length}`;
      this.querySelector('[data-a=play]').textContent = this.t ? 'Пауза' : 'Пуск';
      this.querySelector('[data-a=prev]').disabled = !this.i; this.querySelector('[data-a=next]').disabled = this.i === q.frames.length - 1;
      this.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.m === this.mode));
    }
  }
  if (!customElements.get('astar-demo')) customElements.define('astar-demo', AStarDemo);
})();
