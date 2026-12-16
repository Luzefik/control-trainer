/* Мінімальний Markdown + KaTeX.
   Підтримує: ### заголовки, абзаци, - та 1. списки, | таблиці |, **жирний**, *курсив*, `код`,
   $…$ і $$…$$ (через katex.renderToString), рядки сирого HTML (починаються з «<»),
   «!minors 5 4 0; 1 8 2; 0 5 4» — матриця з обведеними кутовими мінорами Δ1…Δn. */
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
      while (i < lines.length && lines[i].trim() && !/^\u0001\d+\u0001$/.test(lines[i]) && !/^(\s*<|!minors )/.test(lines[i]) &&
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
