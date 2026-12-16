/* Рендер конспектів: розділи, кольорові блоки, ланцюжки, посилання на слайди. Дані — notes-1..3.js */
(function () {
  const LABEL = { def: 'Означення', key: 'Ключове', math: 'Формула', warn: 'Увага', nuance: 'Нюанс', ex: 'Приклад', exam: 'На іспиті', sum: 'Коротко' };
  window.NOTE_FILTERS = [['math', 'Формули'], ['ex', 'Приклади'], ['nuance', 'Нюанси'], ['warn', 'Увага'], ['sum', 'Підсумок']];
  const lite = s => s.trim().split(/(\$[^$]+\$)/).map((x, i) => i % 2 ? x : lite1(x)).join('');
  const lite1 = s => esc(s).replace(/\\\*/g, '&#42;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const cache = {};
  window.noteSections = n => cache[n] || (cache[n] = ((window.NOTES || {})[n] || '').split(/^## /m).slice(1).map(p => {
    const k = p.indexOf('\n'), title = p.slice(0, k);
    return { title, plain: title.replace(/\{s:[^}]*\}/g, '').replace(/\\\*/g, '*').trim(), body: p.slice(k + 1) };
  }));
  window.noteMinutes = n => Math.max(1, Math.round(((window.NOTES || {})[n] || '').split(/\s+/).length / 90));
  const pre = src => src.split('\n').map(l => {
    let m;
    if ((m = l.match(/^:::(\w+)\s*(.*)$/))) return `<div class="co co-${m[1]}"><div class="coh"><span class="cot">${LABEL[m[1]]}</span>${m[2] ? `<span>${lite(m[2])}</span>` : ''}</div><div class="cob">`;
    if (/^:::\s*$/.test(l)) return '</div></div>';
    if (l.startsWith('>> ')) return `<div class="flow">${l.slice(3).split(' > ').map(x => `<span>${lite(x)}</span>`).join('<i aria-hidden="true">→</i>')}</div>`;
    return l;
  }).join('\n');
  const quick = n => { const q = (window.NOTE_QUICK || {})[n]; return q ? `<div class="quick"><div class="qh">Якщо є лише 20 хвилин</div>${md(q.map((x, i) => `${i + 1}. ${x}`).join('\n'))}</div>` : ''; };
  const check = n => { const q = (window.NOTE_CHECK || {})[n]; return q ? `<section class="nsec qa"><h3>Перевір себе</h3>${md(q.map(([a, b]) => `<details><summary>${lite(a)}</summary><div>${lite(b)}</div></details>`).join('\n'))}</section>` : ''; };
  window.notesHTML = (n, full) => quick(n) + noteSections(n).map((s, i) => {
    const sum = /^Підсумок/.test(s.plain);
    return (sum ? check(n) : '') + `<section class="nsec${sum ? ' last' : ''}" id="n${i + 1}" style="--c:var(--n${i % 6 + 1})">` + md('## ' + s.title + '\n' + pre(s.body))
      .replace(/<h3>/, `<h3><span class="nn">${i + 1}</span>`)
      .replace(/==([^=<>]*(?:<[^>]+>[^=<>]*)*)==/g, '<mark class="hl">$1</mark>')
      .replace(/\{s:(\d+)([-\d,]*)\}/g, (_, a, b) => full ? `<a class="sl" href="#lectures/${n}/${a}" title="Відкрити слайд">сл. ${a}${b.replace(/-/g, '–')}</a>` : `<span class="sl">сл. ${a}${b.replace(/-/g, '–')}</span>`) + '</section>';
  }).join('');
})();
