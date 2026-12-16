/* Мінімальний Markdown + KaTeX.
   Підтримує: ### заголовки, абзаци, - та 1. списки, | таблиці |, **жирний**, *курсив*, `код`,
   $…$ і $$…$$ (через katex.renderToString), рядки сирого HTML (починаються з «<»),
   «!minors 5 4 0; 1 8 2; 0 5 4» — матриця з обведеними кутовими мінорами Δ1…Δn,
   «!hodograph 1 2 3 1; 1 1 1 5» — годографи Михайлова (коефіцієнти від найвищого степеня),
   «!fig rrt» — готова схема з js/figs.js,
   «!astar» — покрокова анімація A* (js/astar-demo.js). */
(function () {
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function tex(src, display) {
    if (window.katex) {
      try { return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: 'ignore' }); }
      catch (e) { /* падаємо в запасний варіант */ }
    }
    return display ? '<div class="katex-display"><code>' + esc(src) + '</code></div>' : '<code>' + esc(src) + '</code>';
  }

  function inline(s, math) {
    // s вже не містить формул (замінені на \u0000N\u0000)
    let h = esc(s.replace(/\\\*/g, '\u0002'))
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*(\S[^*\n]*?\S|\S)\*(?!\w)/g, '$1<i>$2</i>')
      .replace(/\u0002/g, '*')
      .replace(/\[([^\]]+)\]\((#[^)]+|https?:[^)]+)\)/g, '<a href="$2">$1</a>');
    return h.replace(/\u0000(\d+)\u0000/g, (_, i) => math[+i]);
  }

  const det = M => M.length === 1 ? M[0][0] : M[0].reduce((s, x, j) => s + (j % 2 ? -1 : 1) * (x ? x * det(M.slice(1).map(r => r.filter((_, c) => c !== j))) : 0), 0);
  function minors(src) {
    const M = src.split(';').map(r => r.trim().split(/\s+/).map(Number)), n = M.length;
    const show = x => String(Math.round(x * 1000) / 1000).replace('.', ',').replace('-', '−');
    return '<div class="minors">' + M.map((_, q) => {
      const k = q + 1, d = show(det(M.slice(0, k).map(r => r.slice(0, k))));
      return `<figure><div class="mx" role="img" aria-label="Мінор ${k}: лівий верхній блок ${k}×${k}, дорівнює ${d}"><span class="fr" style="grid-area:1/1/${k + 1}/${k + 1}"></span>` +
        M.map((r, i) => r.map((x, j) => `<span class="${i < k && j < k ? 'in' : ''}" style="grid-area:${i + 1}/${j + 1}">${show(x)}</span>`).join('')).join('') +
        `</div><figcaption>${tex(`\\Delta_{${k}}=${d.replace(',', '{,}').replace('−', '-')}`, false)}</figcaption></figure>`;
    }).join('') + '</div>';
  }

  // Годограф X(jω)=U+jV: крива, перетини осей, порядок квадрантів
  let hid = 0;
  function hodograph(src) {
    const a = src.trim().split(/\s+/).map(Number), n = a.length - 1, R = ['I', 'II', 'III', 'IV'];
    const at = w => a.reduce((z, c, i) => { const p = n - i, x = c * w ** p; z[p % 2] += p % 4 < 2 ? x : -x; return z; }, [0, 0]);
    const num = x => String(Math.round(x * 100) / 100).replace('.', ',').replace('-', '−');
    const top = 1 + Math.max(...a.slice(1).map(c => Math.abs(c / a[0]))), N = 20000, hits = [];
    for (let q = 0; q < 2; q++) for (let i = 1; i < N; i++) {
      let l = top * i / N, r = top * (i + 1) / N;
      if (at(l)[q] === 0 || at(l)[q] * at(r)[q] < 0) {
        if (at(l)[q] !== 0) for (let t = 0; t < 50; t++) { const m = (l + r) / 2; at(l)[q] * at(m)[q] <= 0 ? r = m : l = m; }
        hits.push({ w: l, q });
      }
    }
    hits.sort((x, y) => x.w - y.w);
    const zero = hits.some((h, i) => i && Math.abs(h.w - hits[i - 1].w) < 1e-6);
    const end = (hits.length ? hits[hits.length - 1].w : 1) * 1.18;
    const cuts = [0, ...hits.map(h => h.w), end], quad = [];
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i] - cuts[i - 1] < 1e-6) continue;
      const [u, v] = at((cuts[i] + cuts[i - 1]) / 2), k = u > 0 ? (v > 0 ? 0 : 3) : (v > 0 ? 1 : 2);
      if (quad[quad.length - 1] !== k) quad.push(k);
    }
    const ok = !zero && a.every(c => c > 0) && quad.length === n && quad.every((k, i) => k === i % 4);
    const P = Array.from({ length: 241 }, (_, i) => at(end * i / 240)), W = 340, H = 270, p = 34;
    const lim = q => { const v = P.map(z => z[q]), lo = Math.min(0, ...v), hi = Math.max(0, ...v), d = (hi - lo) || 1; return [Math.min(lo, -d * .16) - d * .04, Math.max(hi, d * .16) + d * .06]; };
    const [u0, u1] = lim(0), [v0, v1] = lim(1);
    const X = u => p / 2 + (u - u0) / (u1 - u0) * (W - p), Y = v => H - p / 2 - (v - v0) / (v1 - v0) * (H - p), f = x => x.toFixed(1);
    const id = 'hg' + (++hid), ox = X(0), oy = Y(0);
    const path = (i, j) => 'M' + P.slice(i, j + 1).map(z => f(X(z[0])) + ' ' + f(Y(z[1]))).join('L');
    // стрілка напряму посередині найдовшої (на екрані) ділянки та на кінці
    const len = [0]; for (let i = 1; i < P.length; i++) len[i] = len[i - 1] + Math.hypot(X(P[i][0]) - X(P[i - 1][0]), Y(P[i][1]) - Y(P[i - 1][1]));
    const far = i => hits.every(h => Math.hypot(X(P[i][0]) - X(at(h.w)[0]), Y(P[i][1]) - Y(at(h.w)[1])) > 30);
    const mid = Math.max(1, P.findIndex((_, i) => len[i] > len[240] * .22 && far(i)));
    const dot = (w, txt, q) => {
      const [u, v] = at(w), x = X(u), y = Y(v);
      // підпис ставимо з боку, вільного від кривої
      const [dx, dy, an] = !w ? [6, 19, 'end'] : q === 1 ? (u > 0 ? [-8, -9, 'end'] : [8, 19, 'start']) : v > 0 ? [-8, 20, 'end'] : [-8, -9, 'end'];
      return `<circle cx="${f(x)}" cy="${f(y)}" r="4.5"/><text x="${f(x + dx)}" y="${f(y + dy)}" text-anchor="${an}">${txt}</text>`;
    };
    const Q = [[W - 12, 20], [12, 20], [12, oy + 19], [W - 12, H - 10]];
    const verdict = zero ? 'проходить через початок координат: межа стійкості' : `${quad.map(k => R[k]).join(' → ')}: ${ok ? 'порядок правильний, система стійка' : 'порядок порушено, система нестійка'}`;
    return `<figure class="hodo${ok ? '' : ' bad'}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Годограф Михайлова, ${verdict}">` +
      `<defs><marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>` +
      `<g class="ax"><path d="M6 ${f(oy)}H${W - 4}M${f(ox)} ${H - 4}V6"/><text x="${W - 4}" y="${f(oy - 7)}" text-anchor="end">U</text><text x="${f(ox + 7)}" y="15">V</text></g>` +
      `<g class="qd">${quad.map(k => k).filter((k, i, z) => z.indexOf(k) === i).map(k => `<text x="${Q[k][0]}" y="${Q[k][1]}" text-anchor="${k % 3 ? 'start' : 'end'}">${R[k]}</text>`).join('')}</g>` +
      `<g class="cv"><path d="${path(0, mid)}" marker-end="url(#${id})"/><path d="${path(mid, 240)}" marker-end="url(#${id})"/></g>` +
      `<g class="pt">${dot(0, 'ω = 0', 1)}${hits.filter((h, i) => !i || h.w - hits[i - 1].w > 1e-6).map(h => dot(h.w, (Math.abs(h.w * 100 - Math.round(h.w * 100)) < 1e-4 ? 'ω = ' : 'ω ≈ ') + num(h.w), h.q)).join('')}</g></svg>` +
      `<figcaption>${tex('X(s)=' + a.map((c, i) => { const q = n - i; return c ? (i && c > 0 ? '+' : '') + (c === 1 && q ? '' : c === -1 && q ? '-' : String(c).replace('.', '{,}')) + (q > 1 ? `s^${q}` : q ? 's' : '') : ''; }).join(''), false)}<br>${verdict}</figcaption></figure>`;
  }

  function md(src) {
    if (src == null) return '';
    src = String(src);
    const math = [];
    // $$…$$ (можуть бути багаторядковими) → окремий блок
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => '\n\u0001' + (math.push(tex(m.trim(), true)) - 1) + '\u0001\n');
    // $…$ у рядку
    src = src.replace(/\$([^$\n]+?)\$/g, (_, m) => '\u0000' + (math.push(tex(m, false)) - 1) + '\u0000');

    const lines = src.split('\n');
    const out = [];
    let i = 0;
    const isTable = l => /^\s*\|.*\|\s*$/.test(l);
    while (i < lines.length) {
      let l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = l.match(/^\u0001(\d+)\u0001$/))) { out.push(math[+m[1]]); i++; continue; }
      if ((m = l.match(/^!minors\s+(.+)$/))) { out.push(minors(m[1])); i++; continue; }
      if ((m = l.match(/^!fig\s+(\w+)\s*$/))) { out.push((window.FIGS || {})[m[1]] || ''); i++; continue; }
      if (/^!astar\s*$/.test(l)) { out.push('<astar-demo></astar-demo>'); i++; continue; }
      if ((m = l.match(/^!hodograph\s+(.+)$/))) { out.push('<div class="hodos">' + m[1].split(';').map(hodograph).join('') + '</div>'); i++; continue; }
      if (/^\s*</.test(l)) { // сирий HTML
        out.push(l.replace(/\u0000(\d+)\u0000/g, (_, k) => math[+k])); i++; continue;
      }
      if ((m = l.match(/^(#{2,5})\s+(.*)$/))) {
        const n = Math.min(5, m[1].length + 1);
        out.push(`<h${n}>${inline(m[2], math)}</h${n}>`); i++; continue;
      }
      if (isTable(l)) {
        const rows = [];
        while (i < lines.length && isTable(lines[i])) rows.push(lines[i++]);
        const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
        let h = '<div class="scroll"><table>';
        let body = rows;
        if (rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1])) {
          h += '<thead><tr>' + cells(rows[0]).map(c => '<th>' + inline(c, math) + '</th>').join('') + '</tr></thead>';
          body = rows.slice(2);
        }
        h += '<tbody>' + body.map(r => '<tr>' + cells(r).map(c => '<td>' + inline(c, math) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
        out.push(h); continue;
      }
      if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
        const ordered = /^\s*\d+[.)]/.test(l);
        const items = [];
        while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
          let it = lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''); i++;
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) it += ' ' + lines[i++].trim();
          items.push('<li>' + inline(it, math) + '</li>');
        }
        out.push(ordered ? '<ol>' + items.join('') + '</ol>' : '<ul>' + items.join('') + '</ul>');
        continue;
      }
      // абзац: збираємо рядки до порожнього / блоку
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^\u0001\d+\u0001$/.test(lines[i]) && !/^(\s*<|!minors |!hodograph |!fig |!astar)/.test(lines[i]) &&
             !/^#{2,5}\s/.test(lines[i]) && !isTable(lines[i]) && !(para.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i]))) {
        para.push(lines[i++]);
      }
      if (!para.length) { out.push(inline(lines[i++], math)); continue; }
      out.push('<p>' + para.map(p => inline(p, math)).join('<br>') + '</p>');
    }
    return out.join('\n');
  }
  window.md = md;
  window.esc = esc;
})();
