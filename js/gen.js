/* Генератори розрахункових задач (теорія керування рухом роботів, УКУ 2026).
   Кожен генератор повертає {title, prompt, answer, steps, check}.
   Числа підібрано так, щоб усе рахувалося вручну, без калькулятора.
   Відповіді перевіряє verify/verify.py (numpy/scipy). */
(function (root) {
  'use strict';

  // ---------- випадковість із зерном ----------
  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.bool = () => f() < 0.5;
    return f;
  }

  // ---------- форматування ----------
  const round = (x, d = 4) => {
    const k = Math.pow(10, d);
    const r = Math.round(x * k) / k;
    return Object.is(r, -0) ? 0 : r;
  };
  // число з комою (для тексту)
  const f = (x, d = 3) => String(round(x, d)).replace('.', ',');
  // число для KaTeX (кома без пробілу)
  const k = (x, d = 3) => String(round(x, d)).replace('.', '{,}');
  const sgnTerm = (c, body, first) => {
    // c·body з правильним знаком, body може бути '' (вільний член)
    if (c === 0) return '';
    const abs = Math.abs(c);
    const coef = (abs === 1 && body) ? '' : k(abs);
    const sign = c < 0 ? '-' : (first ? '' : '+');
    return `${sign}${coef}${body}`;
  };
  // поліном з коефіцієнтами від старшого: [a_n, ..., a_0]
  function poly(coeffs, v = 's') {
    const n = coeffs.length - 1;
    let out = '', first = true;
    coeffs.forEach((c, i) => {
      const p = n - i;
      const body = p === 0 ? '' : (p === 1 ? v : `${v}^{${p}}`);
      const t = sgnTerm(c, body, first);
      if (t) { out += t; first = false; }
    });
    return out || '0';
  }
  const mat = (M) => '\\begin{bmatrix}' + M.map(r => r.map(x => (typeof x === 'number' ? k(x) : x)).join(' & ')).join(' \\\\ ') + '\\end{bmatrix}';
  const det2 = (m) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const det3 = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  function detN(m) {
    const n = m.length;
    if (n === 1) return m[0][0];
    if (n === 2) return det2(m);
    if (n === 3) return det3(m);
    let s = 0;
    for (let j = 0; j < n; j++) {
      const minor = m.slice(1).map(r => r.filter((_, c) => c !== j));
      s += (j % 2 ? -1 : 1) * m[0][j] * detN(minor);
    }
    return s;
  }
  const matmul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, x, i) => s + x * B[i][j], 0)));
  const expand = (roots) => roots.reduce((c, r) => { // ∏(s - r)
    const out = Array(c.length + 1).fill(0);
    c.forEach((x, i) => { out[i] += x; out[i + 1] -= r * x; });
    return out;
  }, [1]);
  function rank(M) {
    const A = M.map(r => r.slice());
    const rows = A.length, cols = A[0].length;
    let r = 0;
    for (let c = 0; c < cols && r < rows; c++) {
      let p = r;
      for (let i = r; i < rows; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
      if (Math.abs(A[p][c]) < 1e-9) continue;
      [A[r], A[p]] = [A[p], A[r]];
      for (let i = 0; i < rows; i++) if (i !== r) {
        const q = A[i][c] / A[r][c];
        for (let j = c; j < cols; j++) A[i][j] -= q * A[r][j];
      }
      r++;
    }
    return r;
  }

  // ---------- матриця Гурвіца ----------
  function hurwitzMatrix(a) { // a = [a_n, ..., a_0], будуємо для a_n>0
    const n = a.length - 1;
    const coef = i => (i < 0 || i > n) ? 0 : a[n - i]; // coef(i) = a_i
    const H = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(coef(n - (2 * c - r) - 1));
      H.push(row);
    }
    return H;
  }
  const minors = H => H.map((_, i) => detN(H.slice(0, i + 1).map(r => r.slice(0, i + 1))));

  // =============== ГЕНЕРАТОРИ ===============
  const G = {};

  // 1. Критерій Гурвіца
  G.hurwitz = {
    title: 'Стійкість за критерієм Рауса–Гурвіца', lecture: 5, method: 'm-hurwitz',
    make(R) {
      const n = R.pick([3, 3, 4]);
      let roots, a;
      const stable = R() < 0.6;
      if (stable) {
        // стійкий: усі корені з від'ємною дійсною частиною
        const opts3 = [[-1, -2, -3], [-1, -1, -2], [-1, -2, -4], [-2, -2, -1], [-1, -3, -3], [-1, -1, -1], [-2, -3, -1]];
        const opts4 = [[-1, -1, -2, -2], [-1, -2, -1, -1], [-1, -1, -1, -3], [-1, -2, -2, -1]];
        roots = R.pick(n === 3 ? opts3 : opts4);
        a = expand(roots);
      } else {
        const c3 = [[1, 2, 3, 8], [1, 1, 2, 5], [1, 3, 1, 4], [2, 1, 3, 4], [1, 2, 1, 3], [1, 1, 1, 2]];
        const c4 = [[1, 1, 3, 2, 4], [1, 2, 2, 5, 3], [1, 1, 1, 1, 1], [1, 3, 2, 7, 2]];
        a = R.pick(n === 3 ? c3 : c4);
      }
      const H = hurwitzMatrix(a);
      const D = minors(H);
      const ok = a[0] > 0 && D.every(d => d > 0);
      const num = R.pick([[1], [1, 2], [2], [1, 1], [3]]);
      const prompt = `Дослідіть стійкість системи з передавальною функцією
$$G(s)=\\dfrac{${poly(num)}}{${poly(a)}}$$
за критерієм Рауса–Гурвіца: запишіть характеристичне рівняння, матрицю Гурвіца, обчисліть усі головні кутові мінори й зробіть висновок.`;
      const steps = [
        `**Характеристичне рівняння** (знаменник = 0): $${poly(a)}=0$, порядок $n=${n}$, коефіцієнти від найвищого степеня: ${a.map((c, i) => `$a_{${i}}=${k(c)}$`).join(', ')}.`,
        `**Необхідна умова:** усі $a_i>0$ — ${a.every(c => c > 0) ? 'виконується' : 'не виконується'}.`,
        `**Матриця Гурвіца** (на діагоналі — коефіцієнти при $s^{n-1},s^{n-2},\\dots,s^0$; у кожному стовпці вгору від діагоналі йдуть коефіцієнти при нижчих степенях, вниз — при вищих; поза межами — 0). За нумерацією лекції 5 це $a_1,a_2,\\dots,a_n$, де $a_0$ — старший коефіцієнт:
$$H=${mat(H)}$$`,
        `**Головні мінори** — визначники обведених блоків: ${D.map((d, i) => `$\\Delta_{${i + 1}}=${k(d)}$`).join('; ')}.\n\n!minors ${H.map(r => r.join(' ')).join('; ')}`,
        `**Висновок:** ${ok ? 'усі мінори додатні — система **асимптотично стійка**.' : `не всі мінори додатні (${D.map((d, i) => d <= 0 ? `$\\Delta_{${i + 1}}=${k(d)}$` : null).filter(Boolean).join(', ')}) — система **нестійка** (або на межі стійкості, якщо мінор рівно 0).`}`,
        `**Перевірка:** для кубічного полінома $a_0s^3+a_1s^2+a_2s+a_3$ достатньо $a_i>0$ і $a_1a_2>a_0a_3$.`
      ];
      return {
        prompt, steps,
        answer: `$\\Delta=${D.map(x => k(x)).join(';\\ ')}$ → ${ok ? 'стійка' : 'нестійка'}`,
        check: {type: 'hurwitz', a, H, D, stable: ok}
      };
    }
  };

  // 2. Межа стійкості за параметром K
  G.hurwitzK = {
    title: 'Діапазон коефіцієнта K, за якого система стійка', lecture: 5, method: 'm-hurwitz',
    make(R) {
      // s^3 + a s^2 + b s + K  (або з K·c)
      const a = R.int(2, 6), b = R.int(2, 8), c = R.pick([1, 1, 2]);
      const lim = a * b / c;
      const prompt = `Характеристичне рівняння замкненої системи
$$s^{3}+${a}s^{2}+${b}s+${c === 1 ? '' : c}K=0.$$
За критерієм Гурвіца знайдіть усі значення $K$, за яких система асимптотично стійка.`;
      const steps = [
        `Коефіцієнти: $a_0=1$ (при найвищому степені), $a_1=${a},\\ a_2=${b},\\ a_3=${c === 1 ? '' : c}K$.`,
        `Матриця Гурвіца: $$H=\\begin{bmatrix}${a} & ${c === 1 ? '' : c}K & 0\\\\ 1 & ${b} & 0\\\\ 0 & ${a} & ${c === 1 ? '' : c}K\\end{bmatrix}$$`,
        `$\\Delta_1=${a}>0$; $\\Delta_2=${a}\\cdot${b}-${c === 1 ? '' : c}K>0 \\Rightarrow K<${k(lim)}$; $\\Delta_3=${c === 1 ? '' : c}K\\,\\Delta_2>0 \\Rightarrow K>0$.`,
        `**Відповідь:** $0<K<${k(lim)}$. При $K=${k(lim)}$ система на межі стійкості (незгасаючі коливання з $\\omega=\\sqrt{${b}}$).`
      ];
      return {prompt, steps, answer: `$0<K<${k(lim)}$`, check: {type: 'hurwitzK', a, b, c, lim}};
    }
  };

  // 3. Критерій Михайлова
  G.mikhailov = {
    title: 'Стійкість за критерієм Михайлова', lecture: 5, method: 'm-mikhailov',
    make(R) {
      const sets = [[1, 2, 3, 2], [1, 3, 4, 2], [1, 2, 2, 1], [1, 6, 11, 6], [1, 4, 5, 2], [1, 1, 4, 6], [1, 1, 1, 4], [1, 2, 8, 4], [1, 3, 3, 12]];
      const [a3, a2, a1, a0] = R.pick(sets);
      const wu = a0 / a2, wv = a1 / a3; // квадрати
      const stable = wu < wv;
      const prompt = `Дослідіть стійкість системи з характеристичним поліномом
$$X(s)=${poly([a3, a2, a1, a0])}$$
за критерієм Михайлова: запишіть $U(\\omega)$ і $V(\\omega)$, знайдіть їхні корені й опишіть хід годографа.`;
      const steps = [
        `Підставляємо $s=j\\omega$: $X(j\\omega)=${a0}-${a2}\\omega^2 + j(${a1}\\omega-${a3 === 1 ? '' : a3}\\omega^3)$.`,
        `$U(\\omega)=${a0}-${a2}\\omega^2$, $V(\\omega)=\\omega(${a1}-${a3 === 1 ? '' : a3}\\omega^2)$.`,
        `Корені: $U=0$ при $\\omega_1^2=${k(wu)}$; $V=0$ при $\\omega=0$ і $\\omega_2^2=${k(wv)}$.`,
        `При $\\omega=0$: $X=${a0}>0$ (додатна дійсна піввісь). ${stable ? `Корені чергуються: $0<\\omega_1<\\omega_2$, тож годограф послідовно проходить квадранти I → II → III, тобто $n=3$ квадранти проти годинникової стрілки.` : `Чергування порушено ($\\omega_1^2 ${wu === wv ? '=' : '>'} \\omega_2^2$): годограф ${wu === wv ? 'проходить через початок координат' : 'не проходить послідовно 3 квадранти'}.`}\n\n!hodograph ${a3} ${a2} ${a1} ${a0}`,
        `**Висновок:** система ${stable ? '**стійка**' : (wu === wv ? '**на межі стійкості**' : '**нестійка**')}. Перевірка Гурвіцем ($a_0$ — при найвищому степені): $a_1a_2=${a2 * a1}$ ${a2 * a1 > a3 * a0 ? '>' : (a2 * a1 === a3 * a0 ? '=' : '<')} $a_0a_3=${a3 * a0}$.`
      ];
      return {prompt, steps, answer: stable ? 'стійка (корені U і V чергуються)' : (wu === wv ? 'на межі стійкості' : 'нестійка'), check: {type: 'mikhailov', a: [a3, a2, a1, a0], stable, wu, wv}};
    }
  };

  // 4. Від диференціального рівняння до моделі змінних стану
  G.ode2ss = {
    title: 'Модель «вхід-вихід» → модель змінних стану і передавальна функція', lecture: 2, method: 'm-models',
    make(R) {
      const roots = R.pick([[-1, -2], [-1, -3], [-2, -3], [-1, -4], [-2, -2], [-1, -1, -2], [-1, -2, -3], [-1, -1, -3]]);
      const den = expand(roots); // [1, a_{n-1}, ..., a0]
      const n = den.length - 1;
      const b0 = R.int(1, 6);
      const dy = i => i === 0 ? 'y' : (i === 1 ? '\\dot y' : (i === 2 ? '\\ddot y' : `y^{(${i})}`));
      const lhs = den.map((c, i) => sgnTerm(c, dy(n - i), i === 0)).join('');
      const A = [];
      for (let i = 0; i < n - 1; i++) A.push(Array.from({length: n}, (_, j) => (j === i + 1 ? 1 : 0)));
      A.push(den.slice(1).reverse().map(c => -c));
      const B = Array.from({length: n}, (_, i) => [i === n - 1 ? b0 : 0]);
      const C = [Array.from({length: n}, (_, i) => (i === 0 ? 1 : 0))];
      const prompt = `Динаміку ланки робота описує рівняння
$$${lhs}=${b0}u.$$
**А.** Запишіть модель «вхід-стан-вихід» (матриці $A, B, C, D$), обравши змінні стану $x_1=y${n > 1 ? ',\\ x_2=\\dot y' : ''}${n > 2 ? ',\\ x_3=\\ddot y' : ''}$.
**Б.** Запишіть передавальну функцію $G(s)$, її порядок і полюси.`;
      const steps = [
        `Змінні стану: ${Array.from({length: n}, (_, i) => `$x_${i + 1}=${dy(i)}$`).join(', ')}. Тоді ${Array.from({length: n - 1}, (_, i) => `$\\dot x_${i + 1}=x_${i + 2}$`).join(', ')}.`,
        '',
        `$$A=${mat(A)},\\quad B=${mat(B)},\\quad C=${mat(C)},\\quad D=0.$$`,
        `Перетворення Лапласа за нульових початкових умов: $$G(s)=\\dfrac{Y(s)}{U(s)}=\\dfrac{${b0}}{${poly(den)}}.$$`,
        `Порядок $n=${n}$ (степінь знаменника = розмір $A$). Полюси: ${roots.map(r => `$s=${r}$`).join(', ')} — усі від'ємні, ланка стійка.`
      ];
      steps[1] = `Зі старшої похідної: $\\dot x_${n}=${den.slice(1).map((c, i) => sgnTerm(-c, `x_${n - i}`, i === 0)).join('')}+${b0}u$.`;
      return {prompt, steps, answer: `$G(s)=\\dfrac{${b0}}{${poly(den)}}$, $n=${n}$, полюси ${roots.join('; ')}`, check: {type: 'ode2ss', A, B, C, num: [b0], den, roots}};
    }
  };

  // 5. Від моделі змінних стану до передавальної функції
  G.ss2tf = {
    title: 'Модель змінних стану → передавальна функція', lecture: 2, method: 'm-models',
    make(R) {
      let A, ok = false;
      while (!ok) {
        A = [[R.int(-4, 1), R.int(-2, 3)], [R.int(-3, 2), R.int(-5, 0)]];
        const tr = A[0][0] + A[1][1], d = det2(A);
        ok = d !== 0 && (tr * tr - 4 * d) >= 0 && Number.isInteger(Math.sqrt(tr * tr - 4 * d));
      }
      const B = R.pick([[[0], [1]], [[1], [0]], [[1], [1]], [[0], [2]]]);
      const C = R.pick([[[1, 0]], [[0, 1]], [[1, 1]]]);
      const tr = A[0][0] + A[1][1], d = det2(A);
      const den = [1, -tr, d];
      // C adj(sI-A) B ; adj = [[s - a22, a12],[a21, s - a11]]
      const b1 = B[0][0], b2 = B[1][0], c1 = C[0][0], c2 = C[0][1];
      // adj·B = [ (s-a22) b1 + a12 b2 ; a21 b1 + (s - a11) b2 ]
      const v1 = [b1, -A[1][1] * b1 + A[0][1] * b2];
      const v2 = [b2, A[1][0] * b1 - A[0][0] * b2];
      const num = [c1 * v1[0] + c2 * v2[0], c1 * v1[1] + c2 * v2[1]];
      const disc = Math.sqrt(tr * tr - 4 * d);
      const p1 = (tr + disc) / 2, p2 = (tr - disc) / 2;
      const stable = p1 < 0 && p2 < 0;
      const prompt = `Задано модель «вхід-стан-вихід»
$$\\dot x = ${mat(A)}x+${mat(B)}u,\\qquad y=${mat(C)}x.$$
Знайдіть передавальну функцію $G(s)=C(sI-A)^{-1}B$, її полюси й нулі. Чи стійка система?`;
      const zero = num[0] !== 0 ? -num[1] / num[0] : null;
      const steps = [
        `$sI-A=${mat([[`s${A[0][0] <= 0 ? '+' + k(-A[0][0]) : '-' + k(A[0][0])}`, k(-A[0][1])], [k(-A[1][0]), `s${A[1][1] <= 0 ? '+' + k(-A[1][1]) : '-' + k(A[1][1])}`]])}$, $\\det(sI-A)=${poly(den)}$.`,
        `$(sI-A)^{-1}=\\dfrac{1}{\\det(sI-A)}${mat([[`s${A[1][1] <= 0 ? '+' + k(-A[1][1]) : '-' + k(A[1][1])}`, k(A[0][1])], [k(A[1][0]), `s${A[0][0] <= 0 ? '+' + k(-A[0][0]) : '-' + k(A[0][0])}`]])}$ (приєднана матриця $2\\times2$: поміняти діагональ, змінити знак позадіагональних).`,
        `$C\\,\\mathrm{adj}(sI-A)\\,B = ${poly(num)}$.`,
        `$$G(s)=\\dfrac{${poly(num)}}{${poly(den)}}$$`,
        `Полюси — корені $${poly(den)}=0$: $s_1=${k(p1)},\\ s_2=${k(p2)}$ (збігаються з власними числами $A$). ${zero !== null ? `Нуль: $s=${k(zero)}$.` : 'Нулів немає.'} ${num[0] === 0 && num[1] === 0 ? 'Чисельник нульовий — вихід не залежить від входу.' : ''}`,
        `Система ${stable ? '**стійка** (обидва полюси від\'ємні)' : '**нестійка** (є полюс із $\\mathrm{Re}\\,s\\ge0$)'}. ${zero !== null && (Math.abs(zero - p1) < 1e-9 || Math.abs(zero - p2) < 1e-9) ? '**Увага:** нуль скорочується з полюсом — це ознака неповної керованості або спостережуваності.' : ''}`
      ];
      return {prompt, steps, answer: `$G(s)=\\dfrac{${poly(num)}}{${poly(den)}}$; полюси ${k(p1)}, ${k(p2)}`, check: {type: 'ss2tf', A, B, C, num, den, poles: [p1, p2]}};
    }
  };

  // 6. Керованість і спостережуваність
  G.ctrbobsv = {
    title: 'Керованість і спостережуваність (критерій Калмана)', lecture: 5, method: 'm-kalman',
    make(R) {
      const n = R.pick([2, 2, 3]);
      let A, B, C;
      if (n === 2) {
        A = R.pick([[[0, 1], [0, 0]], [[0, 1], [-2, -3]], [[-1, 0], [0, -2]], [[-1, 1], [0, -1]], [[0, 1], [-1, 0]], [[-2, 0], [0, -2]]]);
        B = R.pick([[[0], [1]], [[1], [0]], [[1], [1]], [[1], [-1]]]);
        C = R.pick([[[1, 0]], [[0, 1]], [[1, 1]]]);
      } else {
        A = R.pick([[[0, 1, 0], [0, 0, 1], [-6, -11, -6]], [[0, 1, 0], [0, 0, 1], [0, 0, 0]], [[-1, 0, 0], [0, -2, 0], [0, 0, -3]], [[0, 1, 0], [0, 0, 0], [0, 0, -1]]]);
        B = R.pick([[[0], [0], [1]], [[1], [1], [0]], [[0], [1], [1]], [[1], [0], [0]]]);
        C = R.pick([[[1, 0, 0]], [[0, 1, 0]], [[0, 0, 1]], [[1, 1, 1]]]);
      }
      const cols = [B];
      for (let i = 1; i < n; i++) cols.push(matmul(A, cols[i - 1]));
      const Co = Array.from({length: n}, (_, r) => cols.map(c => c[r][0]));
      const rowsO = [C];
      for (let i = 1; i < n; i++) rowsO.push(matmul(rowsO[i - 1], A));
      const Ob = rowsO.map(r => r[0]);
      const rc = rank(Co), ro = rank(Ob);
      const dC = detN(Co), dO = detN(Ob);
      const prompt = `Для системи
$$\\dot x=${mat(A)}x+${mat(B)}u,\\qquad y=${mat(C)}x$$
перевірте керованість (пара $A,B$) і спостережуваність (пара $A,C$) за критерієм Калмана.`;
      const steps = [
        `Матриця керованості $C_0=[B,\\ AB${n > 2 ? ',\\ A^2B' : ''}]$: ${cols.map((c, i) => `$${i === 0 ? 'B' : (i === 1 ? 'AB' : 'A^2B')}=${mat(c)}$`).join(', ')}.`,
        `$$C_0=${mat(Co)},\\quad \\det C_0=${k(dC)}\\Rightarrow \\mathrm{rank}\\,C_0=${rc}.$$`,
        `Система ${rc === n ? '**керована**' : `**некерована** ($\\mathrm{rank}=${rc}<n=${n}$)`}.`,
        `Матриця спостережуваності $Q_0=[C;\\ CA${n > 2 ? ';\\ CA^2' : ''}]$: ${rowsO.map((r, i) => `$${i === 0 ? 'C' : (i === 1 ? 'CA' : 'CA^2')}=${mat(r)}$`).join(', ')}.`,
        `$$Q_0=${mat(Ob)},\\quad \\det Q_0=${k(dO)}\\Rightarrow \\mathrm{rank}\\,Q_0=${ro}.$$`,
        `Система ${ro === n ? '**спостережувана**' : `**неспостережувана** ($\\mathrm{rank}=${ro}<n=${n}$)`}.`
      ];
      return {prompt, steps, answer: `${rc === n ? 'керована' : 'некерована'} (rank $C_0$=${rc}); ${ro === n ? 'спостережувана' : 'неспостережувана'} (rank $Q_0$=${ro})`, check: {type: 'ctrbobsv', A, B, C, rc, ro}};
    }
  };

  // 7. Лінеаризація маятника + дискретизація Ейлера
  G.linearize = {
    title: 'Лінеаризація маятника і дискретизація методом Ейлера', lecture: 3, method: 'm-linearize',
    make(R) {
      const gl = R.pick([10, 20, 25, 40]); // g/l
      const ml2 = R.pick([0.5, 1, 2, 4]);   // m l^2
      const b = R.pick([0.5, 1, 2]);         // коеф. в'язкого тертя
      const up = R.bool();                   // верхнє положення
      const T = R.pick([0.05, 0.1]);
      const sgn = up ? 1 : -1;               // cos(π) = -1
      const a21 = up ? gl : -gl, a22 = -b / ml2, b2 = 1 / ml2;
      const A = [[0, 1], [a21, a22]], B = [[0], [b2]];
      const Ad = [[1, T], [a21 * T, 1 + a22 * T]], Bd = [[0], [b2 * T]];
      const prompt = `Рух маятника з в'язким тертям описує модель (як у домашньому завданні до лекції 3)
$$\\dot x_1 = x_2,\\qquad \\dot x_2=-\\frac{g}{l}\\sin x_1-\\frac{b}{ml^2}x_2+\\frac{M}{ml^2},$$
де $x_1=\\alpha$, $x_2=\\dot\\alpha$, керування $u=M$. Дано: $g/l=${k(gl)}\\ \\text{с}^{-2}$, $ml^2=${k(ml2)}\\ \\text{кг·м}^2$, $b=${k(b)}\\ \\text{Н·м·с}$.
**А.** Лінеаризуйте модель в околі рівноважного стану $\\alpha_p=${up ? '\\pi' : '0'}$, $\\dot\\alpha_p=0$, $M_p=0$ (матриці $A$, $B$). Чи стійкий цей стан?
**Б.** Виконайте дискретизацію лінеаризованої моделі методом Ейлера (апроксимація вперед) з кроком $T=${k(T)}$ с.`;
      const lam = (() => { // λ^2 - a22 λ - a21 = 0
        const p = -a22, q = -a21; // λ^2 + pλ + q
        const D = p * p - 4 * q;
        return {p, q, D};
      })();
      const steps = [
        `**Перевірка рівноваги:** $f_1=0$, $f_2=-${k(gl)}\\sin(${up ? '\\pi' : '0'})=0$ ✓.`,
        `**Якобіан за станом:** $\\dfrac{\\partial f_2}{\\partial x_1}=-\\frac{g}{l}\\cos x_1\\big|_{${up ? '\\pi' : '0'}}=${k(a21)}$, $\\dfrac{\\partial f_2}{\\partial x_2}=-\\frac{b}{ml^2}=${k(a22)}$.`,
        `$$A=${mat(A)},\\qquad B=\\begin{bmatrix}\\partial f_1/\\partial M\\\\ \\partial f_2/\\partial M\\end{bmatrix}=${mat(B)}.$$`,
        `Характеристичне рівняння $\\det(\\lambda I-A)=\\lambda^2${lam.p >= 0 ? '+' : ''}${k(lam.p)}\\lambda${lam.q >= 0 ? '+' : ''}${k(lam.q)}=0$. ${up ? `Вільний член від'ємний → один корінь додатний → **верхнє положення нестійке**.` : `Усі коефіцієнти додатні (2-й порядок) → **нижнє положення стійке**.`}`,
        `**Ейлер вперед:** $x[k+1]=x[k]+T\\,(Ax[k]+Bu[k])$, тобто $A_d=I+AT$, $B_d=BT$:
$$A_d=${mat(Ad)},\\qquad B_d=${mat(Bd)}.$$`,
        `Розписано: $x_1[k+1]=x_1[k]+${k(T)}x_2[k]$; $x_2[k+1]=${k(a21 * T)}x_1[k]+${k(1 + a22 * T)}x_2[k]+${k(b2 * T)}M[k]$.`
      ];
      return {prompt, steps, answer: `$A=${mat(A)}$, $B=${mat(B)}$; $A_d=${mat(Ad)}$, $B_d=${mat(Bd)}$; ${up ? 'нестійкий' : 'стійкий'}`, check: {type: 'linearize', gl, ml2, b, up, T, A, B, Ad, Bd}};
    }
  };

  // 8. ZOH для мобільної платформи (подвійний інтегратор)
  G.zoh = {
    title: 'Точна дискретизація (ZOH) моделі мобільної платформи', lecture: 3, method: 'm-discretize',
    make(R) {
      const m = R.pick([2, 4, 5, 10, 20]);
      const T = R.pick([0.1, 0.2, 0.5]);
      const A = [[0, 1], [0, 0]], B = [[0], [1 / m]];
      const Ad = [[1, T], [0, 1]], Bd = [[T * T / (2 * m)], [T / m]];
      const prompt = `Мобільна платформа масою $m=${m}$ кг: $m\\ddot x=F$. Стан $x_1=x$, $x_2=\\dot x$, керування $u=F$.
**А.** Запишіть неперервну модель змінних стану.
**Б.** Знайдіть дискретну модель методом фіксатора нульового порядку (ZOH) з $T=${k(T)}$ с: $A_d=e^{AT}$, $B_d=\\int_0^T e^{A\\tau}d\\tau\\,B$.
**В.** Чим відрізняється $B_d$ від результату методу Ейлера?`;
      const steps = [
        `$A=${mat(A)}$, $B=${mat([[0], ['1/' + m]])}$.`,
        `$A^2=0$ (нільпотентна), тому ряд обривається: $e^{AT}=I+AT=${mat(Ad)}$.`,
        `$\\int_0^T e^{A\\tau}d\\tau=\\begin{bmatrix}T & T^2/2\\\\0 & T\\end{bmatrix}$, отже $B_d=\\begin{bmatrix}T^2/(2m)\\\\ T/m\\end{bmatrix}=${mat(Bd)}$.`,
        `Модель: $x_1[k+1]=x_1[k]+${k(T)}x_2[k]+${k(Bd[0][0], 5)}F[k]$, $x_2[k+1]=x_2[k]+${k(Bd[1][0], 5)}F[k]$.`,
        `Ейлер вперед дає $A_d=I+AT$ (те саме), але $B_d=BT=${mat([[0], [T / m]])}$ — сила не впливає на положення за один крок; ZOH враховує $T^2/(2m)$, бо сила стала протягом усього кроку.`
      ];
      return {prompt, steps, answer: `$A_d=${mat(Ad)}$, $B_d=${mat(Bd.map(r => [round(r[0], 5)]))}$`, check: {type: 'zoh', m, T, Ad, Bd}};
    }
  };

  // 9. Теорема Котельникова–Найквіста–Шеннона
  G.nyquist = {
    title: 'Теорема Котельникова–Найквіста–Шеннона, аліасинг', lecture: 3, method: 'm-sampling',
    make(R) {
      const fmax = R.pick([20, 40, 50, 100, 125, 250]);
      const fs = R.pick([2.5, 4, 5, 10].map(m => m * fmax));
      const fn = R.pick([60, 70, 80, 90, 110, 130, 140, 160, 180]);
      const fsA = R.pick([100, 200]);
      // частота-аліас для fn при дискретизації fsA
      let fa = fn % fsA; if (fa > fsA / 2) fa = fsA - fa;
      const prompt = `**А.** Найвища суттєва частота сигналу датчика $f_{\\max}=${fmax}$ Гц. Яка мінімальна теоретична частота дискретизації? Який найбільший період $T$? Якщо обрати $f_s=${fs}$ Гц, яким буде $T$?
**Б.** Сигнал із частотою $${fn}$ Гц дискретизують з $f_s=${fsA}$ Гц без антиаліасингового фільтра. Чи виконано умову теореми? На якій частоті цей сигнал «з'явиться» в дискретних даних?`;
      const steps = [
        `Умова теореми: $f_s>2f_{\\max}=${2 * fmax}$ Гц, тобто $T=1/f_s<${k(1 / (2 * fmax), 5)}$ с (${k(1000 / (2 * fmax), 3)} мс).`,
        `Для $f_s=${fs}$ Гц: $T=1/${fs}=${k(1 / fs, 5)}$ с = ${k(1000 / fs, 3)} мс. Запас $f_s/(2f_{\\max})=${k(fs / (2 * fmax), 2)}$ — на практиці $f_s$ обирають у декілька-десятки разів вищою за граничну частоту.`,
        `**Б.** $f_s/2=${fsA / 2}$ Гц ${fn < fsA / 2 ? '>' : '<'} ${fn} Гц — умова ${fn < fsA / 2 ? 'виконана, аліасингу немає' : 'порушена, виникає аліасинг'}.`,
        `Частота-аліас: $f_a=|f-kf_s|$, найближче кратне: $|${fn}-${Math.round(fn / fsA)}\\cdot${fsA}|=${fa}$ Гц.`
      ];
      return {prompt, steps, answer: `$f_s>${2 * fmax}$ Гц, $T<${k(1 / (2 * fmax), 5)}$ с; аліас ${fa} Гц`, check: {type: 'nyquist', fmax, fs, fn, fsA, fa}};
    }
  };

  // 10. Трапецієподібний профіль швидкості
  G.trapezoid = {
    title: 'Закон зміни швидкості (трапеція) і тривалість руху', lecture: 9, method: 'm-profile',
    make(R) {
      const v = R.pick([0.5, 1, 1.5, 2]);
      const a = R.pick([0.25, 0.5, 1, 2]);
      const tri = R() < 0.25;
      const sa = v * v / (2 * a);
      let L;
      if (tri) L = R.pick([0.5, 1, 1.5].map(x => round(x * 2 * sa, 3)));
      else L = R.pick([2, 3, 4, 5, 10].map(x => round(2 * sa + x * v, 3)));
      const steps = [], tp = v / a;
      let T, ans;
      steps.push(`Розгін з $\\ddot s=a_{\\max}$: $t_р=v/a=${k(v)}/${k(a)}=${k(tp)}$ с, шлях розгону $s_р=v t_р/2=v^2/(2a)=${k(sa)}$ м. Гальмування симетричне: $t_г=${k(tp)}$ с, $s_г=${k(sa)}$ м.`);
      if (L >= 2 * sa) {
        const dt = (L - 2 * sa) / v;
        T = 2 * tp + dt;
        steps.push(`$s_р+s_г=${k(2 * sa)}\\le L=${k(L)}$ — профіль **трапецієподібний**.`);
        steps.push(`Ділянка сталої швидкості: $\\Delta t=(L-s_р-s_г)/v=(${k(L)}-${k(2 * sa)})/${k(v)}=${k(dt)}$ с.`);
        steps.push(`$T=t_р+\\Delta t+t_г=${k(T)}$ с.`);
        steps.push(`**Перевірка (площа під графіком швидкості):** $\\int_0^T\\dot s\\,dt=v(\\Delta t+t_р)=${k(v)}\\cdot(${k(dt)}+${k(tp)})=${k(v * (dt + tp))}$ м $=L$ ✓.`);
        ans = `$t_р=t_г=${k(tp)}$ с, $\\Delta t=${k(dt)}$ с, $T=${k(T)}$ с`;
      } else {
        const vp = Math.sqrt(a * L), t1 = vp / a;
        T = 2 * t1;
        steps.push(`$2s_р=${k(2 * sa)}>L=${k(L)}$ — швидкість $v_{\\max}$ не досягається, профіль **трикутний**.`);
        steps.push(`Пікова швидкість: $v_п=\\sqrt{aL}=\\sqrt{${k(a)}\\cdot${k(L)}}=${k(vp)}$ м/с; $t_р=t_г=v_п/a=${k(t1)}$ с; $T=${k(T)}$ с.`);
        steps.push(`**Перевірка:** площа трикутника $v_п T/2=${k(vp * T / 2)}$ м $=L$ ✓.`);
        ans = `трикутний профіль, $v_п=${k(vp)}$ м/с, $T=${k(T)}$ с`;
      }
      const prompt = `Робот має пройти шлях довжиною $L=${k(L)}$ м зі стану спокою до стану спокою за мінімальний час. Обмеження: $|\\dot s|\\le v_{\\max}=${k(v)}$ м/с, $|\\ddot s|\\le a_{\\max}=${k(a)}$ м/с². Побудуйте закон зміни швидкості (розгін — рівномірний рух — гальмування), знайдіть тривалості ділянок і повну тривалість $T$. Перевірте узгодження з довжиною шляху.`;
      return {prompt, steps, answer: ans, check: {type: 'trapezoid', L, v, a, T}};
    }
  };

  // 11. Профіль швидкості з ділянкою біля перешкоди
  G.obstacle = {
    title: 'Профіль швидкості з обмеженням біля перешкоди', lecture: 9, method: 'm-profile',
    make(R) {
      let v, vs, a, d, L;
      do {
        v = R.pick([1, 2]); vs = R.pick(v === 2 ? [0.5, 1, 0.1] : [0.5, 0.1]);
        a = R.pick([0.5, 1, 2]);
        d = R.pick([1, 2, 4]); // довжина ділянки біля перешкоди
        L = R.pick([20, 24, 30]);
      } while (L - v * v / a - (v * v - vs * vs) / a - d <= 0);
      const ta = v / a, sa = v * v / (2 * a);
      const tdec = (v - vs) / a, sdec = (v * v - vs * vs) / (2 * a);
      const tslow = d / vs;
      const cruise = L - 2 * sa - 2 * sdec - d; // дві ділянки розгону/гальмування до/від 0 + дві зміни швидкості
      const tc = cruise / v;
      const T = 2 * ta + 2 * tdec + tslow + tc;
      const prompt = `Шлях довжиною $L=${L}$ м, посередині — перешкода. На ділянці довжиною $d=${k(d)}$ м біля неї швидкість не повинна перевищувати $v_{safe}=${k(vs)}$ м/с; на решті шляху номінальна швидкість $v=${k(v)}$ м/с. Максимальне прискорення $a_{\\max}=${k(a)}$ м/с². Рух починається і закінчується у стані спокою. Побудуйте сегментований закон зміни швидкості (7 ділянок, як у лекції 9), знайдіть тривалість кожної ділянки й повну тривалість руху.`;
      const steps = [
        `1) Розгін $0\\to v$: $t=${k(ta)}$ с, $s=${k(sa)}$ м. 7) Гальмування $v\\to0$ — те саме.`,
        `3) Гальмування $v\\to v_{safe}$: $t=(v-v_{safe})/a=${k(tdec)}$ с, $s=(v^2-v_{safe}^2)/(2a)=${k(sdec)}$ м. 5) Розгін $v_{safe}\\to v$ — те саме.`,
        `4) Ділянка біля перешкоди: $t=d/v_{safe}=${k(tslow)}$ с.`,
        `2), 6) Рух із $v$: сумарна довжина $L-2\\cdot${k(sa)}-2\\cdot${k(sdec)}-${k(d)}=${k(cruise)}$ м (по ${k(cruise / 2)} м до і після перешкоди), час $${k(cruise)}/${k(v)}=${k(tc)}$ с.`,
        `$T=2\\cdot${k(ta)}+2\\cdot${k(tdec)}+${k(tslow)}+${k(tc)}=${k(T)}$ с.`,
        `**Перевірка:** сума площ під графіком швидкості $=2\\cdot${k(sa)}+2\\cdot${k(sdec)}+${k(d)}+${k(cruise)}=${k(2 * sa + 2 * sdec + d + cruise)}$ м $=L$ ✓.`
      ];
      return {prompt, steps, answer: `$T=${k(T)}$ с`, check: {type: 'obstacle', L, v, vs, a, d, T}};
    }
  };

  // 12. Довжина шляху
  G.pathlen = {
    title: 'Довжина шляху за координатами точок', lecture: 6, method: 'm-path',
    make(R) {
      const vecs = [[3, 4], [4, 3], [6, 8], [8, 6], [5, 12], [12, 5], [0, 5], [5, 0], [0, 3], [4, 0], [-3, 4], [3, -4], [6, 0]];
      const n = R.int(3, 5);
      const scale = R.pick([1, 0.5, 0.1]);
      let p = [0, 0];
      const pts = [p.slice()];
      let L = 0;
      for (let i = 0; i < n; i++) {
        const v = R.pick(vecs);
        p = [p[0] + v[0] * scale, p[1] + v[1] * scale];
        pts.push([round(p[0], 3), round(p[1], 3)]);
        L += Math.hypot(v[0], v[1]) * scale;
      }
      const prompt = `Шлях робота задано послідовністю точок (м): ${pts.map(q => `$(${k(q[0])};\\,${k(q[1])})$`).join(', ')}. Обчисліть довжину шляху як суму довжин відрізків. Де робот має знижувати швидкість (з міркувань стійкості при зміні напрямку)?`;
      const segs = pts.slice(1).map((q, i) => {
        const dx = round(q[0] - pts[i][0], 3), dy = round(q[1] - pts[i][1], 3);
        return `$\\sqrt{${k(dx)}^2+${k(dy)}^2}=${k(Math.hypot(dx, dy))}$`;
      });
      const steps = [
        `$L=\\sum_i\\sqrt{(x_{i+1}-x_i)^2+(y_{i+1}-y_i)^2}$.`,
        `Відрізки: ${segs.join('; ')}.`,
        `$L=${k(L)}$ м.`,
        `Знижувати швидкість — біля внутрішніх вершин ламаної (точки 2…${n}), де змінюється напрямок руху; на прямих ділянках — номінальна швидкість.`
      ];
      return {prompt, steps, answer: `$L=${k(L)}$ м`, check: {type: 'pathlen', pts, L}};
    }
  };

  // 13. A* на сітці
  G.astar = {
    title: 'Алгоритм A* на сітці: g, h, f і шлях', lecture: 8, method: 'm-astar',
    make(R) {
      const W = 6, H = 5;
      let grid, start, goal, res;
      for (let attempt = 0; attempt < 200; attempt++) {
        grid = Array.from({length: H}, () => Array(W).fill(0));
        const nob = R.int(4, 7);
        for (let i = 0; i < nob; i++) grid[R.int(0, H - 1)][R.int(1, W - 2)] = 1;
        start = [R.int(0, H - 1), 0];
        goal = [R.int(0, H - 1), W - 1];
        grid[start[0]][start[1]] = 0; grid[goal[0]][goal[1]] = 0;
        res = dijkstra(grid, start, goal);
        if (res && res.cost >= 5) break;
      }
      const h = (r, c) => { const dx = Math.abs(c - goal[1]), dy = Math.abs(r - goal[0]); return 1.4 * Math.min(dx, dy) + Math.abs(dx - dy); };
      const neigh = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const r = start[0] + dr, c = start[1] + dc;
        if (r < 0 || r >= H || c < 0 || c >= W || grid[r][c]) continue;
        if (dr && dc && (grid[start[0]][c] || grid[r][start[1]])) continue; // не зрізаємо кути
        const g = dr && dc ? 1.4 : 1;
        neigh.push({r, c, g, h: round(h(r, c), 2), f: round(g + h(r, c), 2)});
      }
      neigh.sort((x, y) => x.f - y.f || x.h - y.h);
      const name = (r, c) => `${String.fromCharCode(65 + c)}${r + 1}`;
      const table = '<table class="grid"><tr><th></th>' + Array.from({length: W}, (_, c) => `<th>${String.fromCharCode(65 + c)}</th>`).join('') + '</tr>' +
        grid.map((row, r) => `<tr><th>${r + 1}</th>` + row.map((x, c) => `<td class="${x ? 'ob' : ''}${r === start[0] && c === start[1] ? ' st' : ''}${r === goal[0] && c === goal[1] ? ' gl' : ''}">${r === start[0] && c === start[1] ? 'S' : (r === goal[0] && c === goal[1] ? 'G' : (x ? '■' : ''))}</td>`).join('') + '</tr>').join('') + '</table>';
      const prompt = `Сітка $${W}\\times${H}$ (■ — перешкода, S — старт ${name(...start)}, G — ціль ${name(...goal)}). Переходи у 8 напрямках: по горизонталі/вертикалі вартість 1, по діагоналі 1,4; «зрізати» кут перешкоди по діагоналі не можна. Евристика $h(n)$ — діагональна відстань без урахування перешкод: $h=1{,}4\\min(\\Delta x,\\Delta y)+|\\Delta x-\\Delta y|$.
${table}
**А.** Для всіх сусідів S обчисліть $g$, $h$, $f=g+h$. Яку вершину A* розкриє першою? (За рівних $f$ першою береться вершина з меншим $h$.)
**Б.** Знайдіть вартість оптимального шляху з S у G.`;
      const steps = [
        `Сусіди S: ${neigh.map(n => `${name(n.r, n.c)}: $g=${k(n.g)},\\ h=${k(n.h)},\\ f=${k(n.f)}$`).join('; ')}.`,
        (() => { const tf = neigh.filter(n => n.f === neigh[0].f), th = tf.filter(n => n.h === neigh[0].h);
          return `Першою розкривається вершина з найменшим $f$: **${th.map(n => name(n.r, n.c)).join(' або ')}** ($f=${k(neigh[0].f)}$)` +
            (tf.length > 1 ? (th.length < tf.length ? `; при рівних $f$ вирішує менше $h=${k(neigh[0].h)}$` : '; $f$ і $h$ однакові — підходить будь-яка з них') : '') + '. Вона йде в closed list.'; })(),
        `Оптимальний шлях (A* з допустимою евристикою дає той самий результат, що й Дейкстра): ${res.path.map(p => name(...p)).join(' → ')}.`,
        `Вартість: $${k(res.cost, 2)}$. Перевірка: евристика у старті $h(S)=${k(round(h(...start), 2))}\\le ${k(res.cost, 2)}$ — не завищує, отже A* оптимальний.`
      ];
      return {prompt, steps, answer: `перша — ${neigh.filter(n => n.f === neigh[0].f && n.h === neigh[0].h).map(n => name(n.r, n.c)).join(' або ')}; вартість шляху ${k(res.cost, 2)}`, check: {type: 'astar', grid, start, goal, cost: round(res.cost, 2), first: [neigh[0].r, neigh[0].c], firstF: neigh[0].f}};
    }
  };
  function dijkstra(grid, s, g) {
    const H = grid.length, W = grid[0].length;
    const dist = {}, prev = {};
    const key = (r, c) => r * 100 + c;
    const open = [[0, s[0], s[1]]];
    dist[key(...s)] = 0;
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, r, c] = open.shift();
      if (d > dist[key(r, c)] + 1e-9) continue;
      if (r === g[0] && c === g[1]) {
        const path = [[r, c]];
        let kk = key(r, c);
        while (prev[kk] !== undefined) { kk = prev[kk]; path.unshift([Math.floor(kk / 100), kk % 100]); }
        return {cost: round(d, 2), path};
      }
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= H || nc < 0 || nc >= W || grid[nr][nc]) continue;
        if (dr && dc && (grid[r][nc] || grid[nr][c])) continue;
        const nd = round(d + (dr && dc ? 1.4 : 1), 2);
        if (dist[key(nr, nc)] === undefined || nd < dist[key(nr, nc)] - 1e-9) {
          dist[key(nr, nc)] = nd; prev[key(nr, nc)] = key(r, c); open.push([nd, nr, nc]);
        }
      }
    }
    return null;
  }

  // 14. LQR для скалярної системи + правило Брайсона
  G.lqrScalar = {
    title: 'LQR для системи першого порядку, правило Брайсона', lecture: 13, method: 'm-lqr',
    make(R) {
      // ẋ = a x + b u ; q = 1/xmax^2, r = 1/umax^2; потрібно a^2 + b^2 q/r — повний квадрат
      const combos = [];
      for (const a of [-3, -2, -1, 0, 1, 2, 3]) for (const b of [1, 2]) for (const xm of [0.5, 1, 2]) for (const um of [0.5, 1, 2, 4]) {
        const q = 1 / (xm * xm), r = 1 / (um * um);
        const s = a * a + b * b * q / r;
        const rt = Math.sqrt(s);
        if (Math.abs(rt - Math.round(rt * 2) / 2) < 1e-9 && rt > 0) combos.push({a, b, xm, um, q, r, rt});
      }
      const c = R.pick(combos);
      const {a, b, xm, um, q, r, rt} = c;
      const p = r * (a + rt) / (b * b);
      const kk = -b * p / r;
      const x0 = R.pick([1, 2]);
      const J = p * x0 * x0;
      const prompt = `Об'єкт керування $\\dot x=${a === 0 ? '' : (a === 1 ? 'x' : (a === -1 ? '-x' : a + 'x'))}${a === 0 ? '' : '+'}${b === 1 ? '' : b}u$. Допустимі значення: $|x|\\le x_{\\max}=${k(xm)}$, $|u|\\le u_{\\max}=${k(um)}$.
**А.** За правилом Брайсона знайдіть вагові коефіцієнти $q$ і $r$ критерію $J=\\int_0^\\infty(qx^2+ru^2)dt$.
**Б.** Розв'яжіть рівняння Ріккаті, знайдіть коефіцієнт регулятора $u=kx$ і полюс замкненої системи.
**В.** Обчисліть мінімальне значення $J$ для $x(0)=${x0}$.`;
      const steps = [
        `Брайсон: $q=1/x_{\\max}^2=${k(q)}$, $r=1/u_{\\max}^2=${k(r)}$.`,
        `Скалярне рівняння Ріккаті $A^TP+PA+Q-PBR^{-1}B^TP=0$: $\\ 2ap+q-\\dfrac{b^2p^2}{r}=0$, тобто $${k(b * b / r)}p^2-${k(2 * a)}p-${k(q)}=0$.`,
        `Додатний корінь: $p=\\dfrac{r\\,(a+\\sqrt{a^2+b^2q/r})}{b^2}=\\dfrac{${k(r)}\\,(${a}+\\sqrt{${k(a * a + b * b * q / r)}})}{${b * b}}=${k(p)}$.`,
        `$k=-R^{-1}B^TP=-\\dfrac{b\\,p}{r}=${k(kk)}$, тобто $u=${k(kk)}x$.`,
        `Замкнена система: $\\dot x=(a+bk)x=${k(a + b * kk)}x$ — полюс $${k(a + b * kk)}=-\\sqrt{a^2+b^2q/r}$, стійка${a > 0 ? ' (хоча відкрита система нестійка)' : ''}.`,
        `$J_{\\min}=x_0^TPx_0=p\\,x_0^2=${k(J)}$.`
      ];
      return {prompt, steps, answer: `$q=${k(q)}$, $r=${k(r)}$, $p=${k(p)}$, $k=${k(kk)}$, $J=${k(J)}$`, check: {type: 'lqrScalar', a, b, q, r, p, k: kk, J, x0}};
    }
  };

  // 15. LQR для подвійного інтегратора (мобільна платформа)
  G.lqrDI = {
    title: 'LQR для мобільної платформи (подвійний інтегратор)', lecture: 13, method: 'm-lqr',
    make(R) {
      // ẋ1 = x2, ẋ2 = u/m ; Q = diag(q1, q2), R = r
      // p12 = sqrt(q1 r)/b, p22 = sqrt(r (q2 + 2 p12))/b, k = -[sqrt(q1/r), sqrt((q2+2p12)/r)]
      const combos = [];
      for (const m of [1, 2, 4]) for (const q1 of [1, 4, 9, 16]) for (const q2 of [0, 1, 2, 4, 8]) for (const r of [0.25, 1, 4]) {
        const b = 1 / m;
        const p12 = Math.sqrt(q1 * r) / b;
        const inner = r * (q2 + 2 * p12);
        const s1 = Math.sqrt(q1 / r), s2 = Math.sqrt((q2 + 2 * p12) / r);
        const nice = x => Math.abs(x * 2 - Math.round(x * 2)) < 1e-9;
        if (nice(s1) && nice(s2) && nice(Math.sqrt(inner))) combos.push({m, q1, q2, r, b, p12, p22: Math.sqrt(inner) / b, k1: -s1, k2: -s2});
      }
      const c = R.pick(combos);
      const {m, q1, q2, r, b, p12, p22, k1, k2} = c;
      const p11 = (k1 * k2 === 0) ? 0 : (q1 === 0 ? 0 : null);
      // p11 з рівняння: 0 = -b^2 p12 p22 / r + p11 → p11 = b^2 p12 p22 / r
      const P11 = b * b * p12 * p22 / r;
      const prompt = `Мобільна платформа $m\\ddot x=F$, $m=${m}$ кг. Стан $x_1=x,\\ x_2=\\dot x$, керування $u=F$:
$$\\dot x=\\begin{bmatrix}0&1\\\\0&0\\end{bmatrix}x+\\begin{bmatrix}0\\\\ 1/${m}\\end{bmatrix}u,\\quad J=\\int_0^\\infty(${k(q1)}x_1^2+${k(q2)}x_2^2+${k(r)}u^2)\\,dt.$$
Розв'яжіть рівняння Ріккаті відносно $P=\\begin{bmatrix}p_{11}&p_{12}\\\\p_{12}&p_{22}\\end{bmatrix}$ і знайдіть коефіцієнти LQR-регулятора $u=k_1x_1+k_2x_2$.`;
      const steps = [
        `Позначимо $b=1/m=${k(b)}$. $PBR^{-1}B^TP=\\dfrac{b^2}{r}\\begin{bmatrix}p_{12}^2&p_{12}p_{22}\\\\p_{12}p_{22}&p_{22}^2\\end{bmatrix}$, $A^TP+PA=\\begin{bmatrix}0&p_{11}\\\\p_{11}&2p_{12}\\end{bmatrix}$.`,
        `Елемент (1,1): $q_1-\\dfrac{b^2p_{12}^2}{r}=0\\Rightarrow p_{12}=\\dfrac{\\sqrt{q_1r}}{b}=${k(p12)}$.`,
        `Елемент (2,2): $2p_{12}+q_2-\\dfrac{b^2p_{22}^2}{r}=0\\Rightarrow p_{22}=\\dfrac{\\sqrt{r(q_2+2p_{12})}}{b}=${k(p22)}$.`,
        `Елемент (1,2): $p_{11}=\\dfrac{b^2p_{12}p_{22}}{r}=${k(P11)}$.`,
        `$k=-R^{-1}B^TP=-\\dfrac{b}{r}[p_{12},\\ p_{22}]$: $k_1=-\\sqrt{q_1/r}=${k(k1)}$, $k_2=${k(k2)}$.`,
        `Закон: $F=${k(k1)}x${k2 < 0 ? '' : '+'}${k(k2)}\\dot x$. Замкнена система: $\\ddot x-${k(b * k2)}\\dot x-${k(b * k1)}x=0$ — коефіцієнти додатні, стійка.`
      ];
      return {prompt, steps, answer: `$k_1=${k(k1)}$, $k_2=${k(k2)}$`, check: {type: 'lqrDI', m, q1, q2, r, P: [[P11, p12], [p12, p22]], k: [k1, k2]}};
    }
  };

  // 16. Ціглер–Нікольс
  G.zn = {
    title: 'Налаштування ПІД-регулятора методом Ціглера–Нікольса', lecture: 12, method: 'm-zn',
    make(R) {
      const variant = R.pick([1, 2]);
      const type = R.pick(['П', 'ПІ', 'ПІД']);
      let prompt, steps, kp, ki, kd;
      if (variant === 1) {
        const K = R.pick([2, 4, 5, 8, 10, 20]), T = R.pick([0.5, 1, 2, 4]);
        kp = {П: 0.5, ПІ: 0.45, ПІД: 0.6}[type] * K;
        ki = {П: null, ПІ: 0.54 * K / T, ПІД: 1.125 * K / T}[type];
        kd = {П: null, ПІ: null, ПІД: 0.1 * K * T}[type];
        prompt = `Під час налаштування за методом Ціглера–Нікольса (варіант 1, лекція 12) незгасаючі коливання з'явилися при $k_P=K=${K}$, період коливань $T=${k(T)}$ с. Знайдіть коефіцієнти ${type}-регулятора.`;
        steps = [
          `Варіант 1: критичне підсилення $K=${K}$, період $T=${k(T)}$ с.`,
          `Формули лекції 12 для ${type}: ${type === 'П' ? '$k_P=0{,}5K$' : (type === 'ПІ' ? '$k_P=0{,}45K,\\ k_I=0{,}54K/T$' : '$k_P=0{,}6K,\\ k_I=1{,}125K/T,\\ k_D=0{,}1KT$')}.`,
          `$k_P=${k(kp)}$${ki !== null ? `, $k_I=${k(ki)}$` : ''}${kd !== null ? `, $k_D=${k(kd)}$` : ''}.`,
          type === 'ПІД' ? `*Розбіжність:* у класичній таблиці Ціглера–Нікольса для ПІД $k_I=1{,}2K/T$, $k_D=0{,}075KT$; на іспиті користуйтеся таблицею з лекції.` : 'Перевірте розмірності: $k_I$ — в 1/с, $k_D$ — у с (відносно $k_P$).'
        ];
      } else {
        const L = R.pick([0.2, 0.5, 1]), T = R.pick([2, 3, 4, 5]), K = R.pick([1, 2, 0.5]);
        kp = {П: 1, ПІ: 0.9, ПІД: 1.2}[type] * T / (L * K);
        ki = {П: null, ПІ: 0.3 * T / (K * L * L), ПІД: 0.6 * T / (K * L * L)}[type];
        kd = {П: null, ПІ: null, ПІД: 0.6 * T / K}[type];
        prompt = `Розгінна характеристика об'єкта (відгук на $u=1$) дала параметри: запізнення $L=${k(L)}$ с, стала часу $T=${k(T)}$ с, коефіцієнт підсилення $K=${k(K)}$. За методом Ціглера–Нікольса (варіант 2) знайдіть коефіцієнти ${type}-регулятора.`;
        steps = [
          `$L$, $T$ знаходять за дотичною в точці перегину розгінної характеристики; $K$ — усталене значення виходу.`,
          `Формули лекції 12 для ${type}: ${type === 'П' ? '$k_P=T/(LK)$' : (type === 'ПІ' ? '$k_P=0{,}9T/(LK),\\ k_I=0{,}3T/(KL^2)$' : '$k_P=1{,}2T/(LK),\\ k_I=0{,}6T/(KL^2),\\ k_D=0{,}6T/K$')}.`,
          `$k_P=${k(kp)}$${ki !== null ? `, $k_I=${k(ki)}$` : ''}${kd !== null ? `, $k_D=${k(kd)}$` : ''}.`,
          type === 'ПІ' ? '*Розбіжність:* класична таблиця дає $k_I=0{,}27T/(KL^2)$; на іспиті — таблиця з лекції.' : 'Порада: спершу обчисліть $T/(LK)$, далі множте.'
        ];
      }
      return {prompt, steps, answer: `$k_P=${k(kp)}$${ki !== null ? `, $k_I=${k(ki)}$` : ''}${kd !== null ? `, $k_D=${k(kd)}$` : ''}`, check: {type: 'zn', variant, kind: type, kp, ki, kd}};
    }
  };

  // 17. Дискретний ПІД із насиченням
  G.pid = {
    title: 'Дискретний ПІД-регулятор із насиченням', lecture: 11, method: 'm-pid',
    make(R) {
      const kp = R.pick([1, 2, 4]), ki = R.pick([0.5, 1, 2]), kd = R.pick([0, 0.1, 0.2]);
      const dt = R.pick([0.1, 0.5]);
      const e = [R.pick([1, 2]), R.pick([0.5, 1, 1.5]), R.pick([0.5, 0.25, 0])];
      const umax = R.pick([3, 5, 10]);
      let I = 0, ep = 0;
      const rows = [];
      e.forEach((ej, j) => {
        I += ki * ej * dt;
        const D = j === 0 ? 0 : kd * (ej - ep) / dt;
        const u0 = kp * ej + I + D;
        const u = Math.max(-umax, Math.min(umax, u0));
        rows.push({j: j + 1, e: ej, P: kp * ej, I, D, u0, u});
        ep = ej;
      });
      const prompt = `Дискретний ПІД-регулятор: $u_j=k_Pe_j+u_{I,j}+u_{D,j}$, де $u_{I,j}=u_{I,j-1}+k_Ie_j\\Delta t$, $u_{D,j}=k_D\\dfrac{e_j-e_{j-1}}{\\Delta t}$ (на першому кроці $u_{D,1}=0$, $u_{I,0}=0$). Параметри: $k_P=${k(kp)}$, $k_I=${k(ki)}$, $k_D=${k(kd)}$, $\\Delta t=${k(dt)}$ с. Вихід обмежено сатуратором $|u|\\le${umax}$.
Похибки на трьох кроках: $e_1=${k(e[0])},\\ e_2=${k(e[1])},\\ e_3=${k(e[2])}$. Обчисліть $u_1,u_2,u_3$.`;
      const steps = rows.map(r => `Крок ${r.j}: $P=${k(r.P)}$, $u_I=${k(r.I)}$, $u_D=${k(r.D)}$ → $u_0=${k(r.u0)}$${r.u !== r.u0 ? ` → насичення: $u=${k(r.u)}$` : ''}.`);
      steps.push('*Примітка.* У формулі на слайді 37 лекції 11 перший доданок записано як $k_Pe_{j-1}$ — це, найімовірніше, описка; у стандартній формі пропорційна складова береться від поточної похибки $e_j$.');
      return {prompt, steps, answer: rows.map(r => `$u_${r.j}=${k(r.u)}$`).join(', '), check: {type: 'pid', kp, ki, kd, dt, e, umax, u: rows.map(r => r.u)}};
    }
  };

  // 18. Запас стійкості за амплітудою
  G.gm = {
    title: 'Запас стійкості за амплітудою (GM)', lecture: 5, method: 'm-margins',
    make(R) {
      const a = R.pick([1, 2, 1]), b = R.pick([2, 4, 3, 8].filter(x => x !== a));
      const crit = (a + b) * a * b; // K_крит
      const K = R.pick([crit / 2, crit / 4, crit / 10, crit / 5, crit * 2].map(x => round(x, 3)));
      const wpc = Math.sqrt(a * b);
      const mag = K / crit;
      const GM = crit / K;
      const dB = 20 * Math.log10(GM);
      const prompt = `Розімкнена система $$W(s)=\\dfrac{${k(K)}}{s(s+${a})(s+${b})}.$$
Знайдіть частоту $\\omega_{pc}$, на якій фаза дорівнює $-180^\\circ$, модуль $|W(j\\omega_{pc})|$ і запас стійкості за амплітудою (разах і дБ). Чи стійка замкнена система?`;
      const steps = [
        `$W(j\\omega)=\\dfrac{K}{j\\omega(${a}+j\\omega)(${b}+j\\omega)}$. Знаменник: $j\\omega(${a * b}-\\omega^2)-${a + b}\\omega^2$.`,
        `Фаза $-180^\\circ$, коли знаменник дійсний і від'ємний: $${a * b}-\\omega^2=0\\Rightarrow\\omega_{pc}=\\sqrt{${a * b}}${Number.isInteger(wpc) ? '=' + wpc : '\\approx' + k(wpc, 2)}$ рад/с.`,
        `Тоді знаменник $=-${a + b}\\omega_{pc}^2=-${(a + b) * a * b}$, отже $|W(j\\omega_{pc})|=${k(K)}/${crit}=${k(mag, 4)}$.`,
        `$GM=1/|W(j\\omega_{pc})|=${k(GM, 3)}$ разів $=20\\lg ${k(GM, 3)}\\approx${k(dB, 1)}$ дБ $${GM > 1 ? '> 0' : '\\le 0'}$.`,
        `${GM > 1 ? `Замкнена система **стійка**; ${dB >= 6 ? '$GM \\ge 6$ дБ — норма лекції виконана' : 'але $GM < 6$ дБ — менше рекомендованого'}.` : 'Замкнена система **нестійка**.'} Критичне підсилення $K_{кр}=${crit}$ (те саме дає Гурвіц: $a_1a_2>a_0a_3$).`,
        `Без калькулятора: $20\\lg2\\approx6$, $20\\lg4\\approx12$, $20\\lg5\\approx14$, $20\\lg10=20$ дБ.`
      ];
      return {prompt, steps, answer: `$\\omega_{pc}=\\sqrt{${a * b}}$, $GM=${k(GM, 3)}$ (${k(dB, 1)} дБ)`, check: {type: 'gm', K, a, b, wpc, GM}};
    }
  };

  // 19. Запас стійкості за фазою
  G.pm = {
    title: 'Запас стійкості за фазою (PM)', lecture: 5, method: 'm-margins',
    make(R) {
      // W = K/(s(s+a)); |W|=1 at ω: K = ω sqrt(ω^2 + a^2); PM = 90 - atan(ω/a)
      const a = R.pick([1, 2, 3]);
      const ratio = R.pick([{r: 1, ang: 45, txt: '1'}, {r: Math.sqrt(3), ang: 60, txt: '\\sqrt3'}, {r: 1 / Math.sqrt(3), ang: 30, txt: '1/\\sqrt3'}]);
      const w = a * ratio.r;
      const K = w * Math.sqrt(w * w + a * a);
      const PM = 90 - ratio.ang;
      const Kstr = ratio.r === 1 ? `${a * a === 1 ? '' : a * a}\\sqrt2` : (ratio.ang === 60 ? `${2 * a * a}\\sqrt3` : `\\dfrac{${2 * a * a}}{3}`);
      const prompt = `Розімкнена система $W(s)=\\dfrac{K}{s(s+${a})}$, де $K=${Kstr}\\approx${k(K, 3)}$.
Знайдіть частоту зрізу $\\omega_{gc}$ ($|W(j\\omega_{gc})|=1$), фазу на ній і запас стійкості за фазою PM. Чи достатній запас?`;
      const steps = [
        `$|W(j\\omega)|=\\dfrac{K}{\\omega\\sqrt{\\omega^2+${a * a}}}=1\\Rightarrow\\omega^2(\\omega^2+${a * a})=K^2=${k(K * K, 3)}$.`,
        `Біквадратне рівняння: $\\omega^4+${a * a}\\omega^2-${k(K * K, 3)}=0\\Rightarrow\\omega^2=${k(w * w, 3)}$, $\\omega_{gc}=${k(w, 3)}$ рад/с.`,
        `Фаза: $\\varphi=-90^\\circ-\\arctan(\\omega_{gc}/${a})=-90^\\circ-\\arctan(${ratio.txt})=-${90 + ratio.ang}^\\circ$.`,
        `$PM=180^\\circ+\\varphi=${PM}^\\circ$ $${PM >= 30 ? '\\ge 30^\\circ' : '< 30^\\circ'}$ — ${PM >= 30 ? 'достатньо' : 'замало'}.`,
        `Табличні значення: $\\arctan1=45^\\circ$, $\\arctan\\sqrt3=60^\\circ$, $\\arctan(1/\\sqrt3)=30^\\circ$. GM для цієї системи нескінченний (фаза не досягає $-180^\\circ$).`
      ];
      return {prompt, steps, answer: `$\\omega_{gc}=${k(w, 3)}$ рад/с, $PM=${PM}^\\circ$`, check: {type: 'pm', K, a, w, PM}};
    }
  };

  // 20. Оптимальна швидкодія (bang-bang)
  G.bang = {
    title: 'Оптимальна за швидкодією програма (bang-bang)', lecture: 9, method: 'm-maxprinciple',
    make(R) {
      const sets = [{a1: 2, a2: 2, s: 4}, {a1: 3, a2: 6, s: 4}, {a1: 1, a2: 1, s: 9}, {a1: 4, a2: 4, s: 8}, {a1: 2, a2: 6, s: 12}, {a1: 1, a2: 3, s: 6}, {a1: 5, a2: 5, s: 10}];
      const c = R.pick(sets);
      const m = R.pick([5, 10, 20]);
      const Fmax = c.a1 * m, Fmin = -c.a2 * m;
      const v2 = 2 * c.s * c.a1 * c.a2 / (c.a1 + c.a2);
      const v = Math.sqrt(v2);
      const t1 = v / c.a1, t2 = v / c.a2;
      const prompt = `Мобільна платформа $m\\ddot s=F$, $m=${m}$ кг, обмеження $${Fmin}\\le F\\le${Fmax}$ Н. Перемістити платформу на $s_T=${c.s}$ м зі стану спокою в стан спокою за мінімальний час.
**А.** Який вигляд має оптимальне керування (за принципом максимуму) і скільки буде перемикань?
**Б.** Знайдіть момент перемикання $t_1$, повний час $T$ і максимальну швидкість.`;
      const steps = [
        `Принцип максимуму для задачі швидкодії: $u^*=\\arg\\max H$, $H$ лінійний за $F$ → керування релейне (bang-bang): $F=F_{\\max}$, потім $F=F_{\\min}$.`,
        `Теорема про $n$ інтервалів: система 2-го порядку з дійсними коренями ($s^2=0$) → не більше 2 інтервалів, тобто **1 перемикання**.`,
        `Прискорення: $a_1=F_{\\max}/m=${c.a1}$ м/с², гальмування $a_2=|F_{\\min}|/m=${c.a2}$ м/с².`,
        `$s_T=\\dfrac{v^2}{2a_1}+\\dfrac{v^2}{2a_2}\\Rightarrow v^2=\\dfrac{2s_Ta_1a_2}{a_1+a_2}=${k(v2)}$, $v_{\\max}=${k(v)}$ м/с.`,
        `$t_1=v/a_1=${k(t1)}$ с, $t_2=v/a_2=${k(t2)}$ с, $T=t_1+t_2=${k(t1 + t2)}$ с.`
      ];
      return {prompt, steps, answer: `1 перемикання при $t_1=${k(t1)}$ с, $T=${k(t1 + t2)}$ с, $v_{\\max}=${k(v)}$ м/с`, check: {type: 'bang', m, Fmax, Fmin, s: c.s, t1, T: t1 + t2, v}};
    }
  };

  // 22. PSO: одна ітерація для однієї частинки (лекція 14)
  G.pso = {
    title: 'Оптимайзер PSO: одна ітерація частинки', lecture: 14, method: 'm-neuro',
    make(R) {
      const lo = -5, hi = 5;
      const w = R.pick([0.5, 0.6, 0.7, 0.8]);
      const c1 = R.pick([1, 1.5, 2]), c2 = R.pick([1, 1.5, 2]);
      const iv = () => R.int(-4, 4);
      const x0 = [iv(), iv()];
      const v0 = [R.int(-2, 2), R.int(-2, 2)];
      // p — найкраще положення частинки (не гірше за x0), g — найкраще в рої
      const fx = x => round(x[0] * x[0] + x[1] * x[1], 6);
      let p, g;
      do { p = [R.int(-3, 3), R.int(-3, 3)]; } while (fx(p) > fx(x0));
      do { g = [R.int(-2, 2), R.int(-2, 2)]; } while (fx(g) > fx(p));
      const rv = () => R.pick([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8]);
      const r1 = [rv(), rv()], r2 = [rv(), rv()];
      const v = [0, 1].map(i => round(w * v0[i] + c1 * r1[i] * (p[i] - x0[i]) + c2 * r2[i] * (g[i] - x0[i]), 6));
      const xr = [0, 1].map(i => round(x0[i] + v[i], 6));
      const x = xr.map(t => Math.min(hi, Math.max(lo, t)));
      const clipped = xr.some((t, i) => t !== x[i]);
      const fnew = fx(x), fp = fx(p), fg = fx(g);
      if (fnew === fp || fnew === fg) return G.pso.make(R);   // уникаємо нічиїх: відповідь має бути однозначною
      const pNew = fnew < fp ? x : p;
      const gNew = fx(pNew) < fg ? pNew : g;
      const vec = a => `(${a.map(t => k(t)).join(';\\ ')})`;
      const prompt = `Оптимайзер PSO мінімізує $f(\\mathbf x)=x_1^2+x_2^2$ на домені $[${lo};${hi}]\\times[${lo};${hi}]$ ($D=2$). Для однієї частинки на ітерації $j-1$ відомо:
$\\mathbf x_{j-1}=${vec(x0)}$, $\\mathbf v_{j-1}=${vec(v0)}$, особистий найкращий $\\mathbf p=${vec(p)}$, глобальний найкращий $\\mathbf g=${vec(g)}$.
Параметри: $w=${k(w)}$, $c_1=${k(c1)}$, $c_2=${k(c2)}$; згенеровані випадкові вектори $\\mathbf r_1=${vec(r1)}$, $\\mathbf r_2=${vec(r2)}$.
**А.** Обчисліть нову швидкість $\\mathbf v_j$ і положення $\\mathbf x_j$.
**Б.** Оновіть $\\mathbf p$ і $\\mathbf g$.`;
      const pk = t => (t < 0 ? `(${k(t)})` : k(t));
      const comp = i => `$v_{${i + 1}}=${k(w)}\\cdot${pk(v0[i])}+${k(c1)}\\cdot${k(r1[i])}\\cdot(${k(p[i])}-${pk(x0[i])})+${k(c2)}\\cdot${k(r2[i])}\\cdot(${k(g[i])}-${pk(x0[i])})=${k(v[i])}$`;
      const steps = [
        `Формули руху (лекція 14, сл. 32): $\\mathbf v_j=w\\circ\\mathbf v_{j-1}+c_1\\mathbf r_1\\circ(\\mathbf p_{j-1}-\\mathbf x_{j-1})+c_2\\mathbf r_2\\circ(\\mathbf g_{j-1}-\\mathbf x_{j-1})$, $\\mathbf x_j=\\mathbf x_{j-1}+\\mathbf v_j$; $\\circ$ — покомпонентний добуток.`,
        comp(0), comp(1),
        `$\\mathbf x_j=\\mathbf x_{j-1}+\\mathbf v_j=${vec(xr)}$.` + (clipped ? ` Частинка вийшла за домен → примусово повертаємо на межу: $\\mathbf x_j=${vec(x)}$.` : ' Частинка в межах домену.'),
        `$f(\\mathbf x_j)=${k(fnew)}$, $f(\\mathbf p)=${k(fp)}$ → ` + (fnew < fp ? `$f(\\mathbf x_j)<f(\\mathbf p)$, тому $\\mathbf p=${vec(pNew)}$.` : `покращення немає, $\\mathbf p$ лишається $${vec(p)}$.`),
        `$f(\\mathbf p)=${k(fx(pNew))}$, $f(\\mathbf g)=${k(fg)}$ → ` + (fx(pNew) < fg ? `$\\mathbf g=${vec(gNew)}$.` : `$\\mathbf g$ не змінюється: $${vec(g)}$.`)
      ];
      return {prompt, steps, answer: `$\\mathbf v_j=${vec(v)}$, $\\mathbf x_j=${vec(x)}$, $\\mathbf p=${vec(pNew)}$, $\\mathbf g=${vec(gNew)}$`,
        check: {type: 'pso', w, c1, c2, x0, v0, p, g, r1, r2, lo, hi, v, x, pNew, gNew}};
    }
  };

  // 23. Прямий прохід нейрорегулятора з насиченням (лекція 14)
  G.nnforward = {
    title: 'Нейрорегулятор: прямий прохід і насичення керування', lecture: 14, method: 'm-neuro',
    make(R) {
      const nh = R.pick([2, 3]);
      const st = [R.pick([-2, -1, 1, 2]) / 10, R.pick([-3, -2, -1, 1, 2, 3]) / 10];  // [φ, φ̇]
      const W1 = Array.from({length: nh}, () => [R.int(-5, 5), R.int(-5, 5)]);
      const b1 = Array.from({length: nh}, () => R.pick([-0.5, -0.2, 0, 0.1, 0.2, 0.5]));
      const W2 = Array.from({length: nh}, () => R.int(-6, 6) || 2);
      const b2 = R.pick([-0.5, 0, 0.5]);
      const Fm = R.pick([2, 2.5, 3]);
      const z = W1.map((r, i) => round(r[0] * st[0] + r[1] * st[1] + b1[i], 6));
      const h = z.map(t => Math.max(0, t));
      const Fann = round(W2.reduce((s, wv, i) => s + wv * h[i], 0) + b2, 6);
      const F = Math.min(Fm, Math.max(-Fm, Fann));
      const nin = R.pick([4, 4, 6]), nhid = R.pick([5, 8, 10]);
      const npar = nin * nhid + nhid + nhid + 1;
      const pk = t => (t < 0 ? `(${k(t)})` : k(t));
      const prompt = `Нейрорегулятор формує зусилля на візок $F$ за станом $\\mathbf x=(\\varphi;\\ \\dot\\varphi)=(${k(st[0])};\\ ${k(st[1])})$. Мережа 2–${nh}–1: прихований шар з функцією активації ReLU $\\sigma(z)=\\max(0,z)$ (для розрахунку вручну), вихідний — лінійний; далі насичення $F\\in[-${k(Fm)};\\ ${k(Fm)}]$ Н.
$$W^{(1)}=${mat(W1)},\\quad B^{(1)}=${mat(b1.map(t => [t]))},\\quad W^{(2)}=${mat([W2])},\\quad b^{(2)}=${k(b2)}.$$
**А.** Обчисліть $F_{ANN}$ і керування $F$, що піде на привід.
**Б.** Скільки параметрів (ваг і біасів) має мережа ${nin}–${nhid}–1? Які з них підбирає оптимайзер?`;
      const steps = [
        `Прихований шар: $\\mathbf z=W^{(1)}\\mathbf x+B^{(1)}$: ` + z.map((t, i) => `$z_${i + 1}=${pk(W1[i][0])}\\cdot${pk(st[0])}+${pk(W1[i][1])}\\cdot${pk(st[1])}+${pk(b1[i])}=${k(t)}$`).join('; ') + '.',
        `ReLU: $\\mathbf h=(${h.map(t => k(t)).join(';\\ ')})$ (від'ємні → 0).`,
        `Вихід: $F_{ANN}=W^{(2)}\\mathbf h+b^{(2)}=${k(Fann)}$.`,
        `Насичення (як у лекції 14: $F=F_{ANN}$, якщо $|F_{ANN}|\\le F_{\\max}$, інакше $\\pm F_{\\max}$): $F=${k(F)}$ Н` + (F !== Fann ? ' — спрацювало обмеження.' : '.'),
        `Параметри мережі ${nin}–${nhid}–1: $W^{(1)}$ має $${nhid}\\times${nin}=${nin * nhid}$, $B^{(1)}$ — ${nhid}, $W^{(2)}$ — ${nhid}, $b^{(2)}$ — 1; разом **${npar}**. Усі ваги й біаси $(W,B)$ — аргументи цільової функції $f_{OF}(W,B)$, їх підбирає оптимайзер (напр., PSO): $D=${npar}$.`
      ];
      return {prompt, steps, answer: `$F_{ANN}=${k(Fann)}$, $F=${k(F)}$ Н; параметрів ${npar}`, check: {type: 'nnforward', st, W1, b1, W2, b2, Fm, Fann, F, nin, nhid, npar}};
    }
  };

  // 24. Цільова функція навчання нейрорегулятора (лекція 14, сл. 23)
  G.fof = {
    title: 'Цільова функція навчання нейрорегулятора', lecture: 14, method: 'm-neuro',
    make(R) {
      const xmax = R.pick([1, 0.7]);
      const D = 0.005;
      const triples = [[3, 4], [6, 8], [5, 12], [8, 6]];
      const cand = () => {
        const good = R.bool();
        let fin;
        if (good) fin = [R.pick([-4, -2, 0, 1, 3]), R.pick([-3, -1, 0, 2, 4]), R.pick([-2, 0, 1, 3]), R.pick([-1, 0, 2, 4])].map(t => t / 1000);
        else { const [a, b] = R.pick(triples); const sc = R.pick([1, 10]); fin = [a * sc / 1000, 0, -b * sc / 1000, 0]; if (R.bool()) fin = [fin[2], 0, fin[0], 0]; }
        const mx = R.pick([xmax - 0.1, xmax - 0.2, xmax + 0.1, xmax + 0.3, xmax + 0.05]);
        const Cr = R.pick([0.8, 1.25, 1.5, 2.4, 3.1]);
        return {fin: fin.map(t => round(t, 6)), mx: round(mx, 6), Cr};
      };
      const A = cand(), B = cand();
      const ev = c => {
        const inside = c.fin.every(t => Math.abs(t) <= D + 1e-12);
        const Pg = inside ? 0 : round(1e10 * Math.sqrt(c.fin.reduce((s, t) => s + t * t, 0)), 3);
        const Px = c.mx <= xmax ? 0 : round(1e4 * (c.mx - xmax), 6);
        return {inside, Pg, Px, f: round(Pg + Px + c.Cr, 6)};
      };
      const eA = ev(A), eB = ev(B);
      const sci = x => x === 0 ? '0' : (x >= 1e5 ? (() => { const e = Math.floor(Math.log10(x)); const m = round(x / 10 ** e, 4); return (m === 1 ? '' : k(m) + '\\cdot') + '10^{' + e + '}'; })() : k(x));
      const row = (n, c) => `| ${n} | $${k(c.fin[0])}$ | $${k(c.fin[1])}$ | $${k(c.fin[2])}$ | $${k(c.fin[3])}$ | $${k(c.mx)}$ | $${k(c.Cr)}$ |`;
      const prompt = `Нейрорегулятор переводить маятник на візку у верхнє положення. Цільова функція (лекція 14, сл. 22): $f_{OF}(W,B)=P_{goal}+P_x+Cr\\to\\min$, де
$P_x=0$, якщо $\\max|x(t)|\\le x_{\\max}$, інакше $P_x=10^4(\\max|x(t)|-x_{\\max})$, $x_{\\max}=${k(xmax)}$ м;
$P_{goal}=0$, якщо всі $|\\varphi(T)|,|\\dot\\varphi(T)|,|x(T)|,|\\dot x(T)|\\le\\Delta=0{,}005$, інакше $P_{goal}=10^{10}\\sqrt{\\varphi(T)^2+\\dot\\varphi(T)^2+x(T)^2+\\dot x(T)^2}$.
Симуляція двох наборів ваг дала:

| Набір | $\\varphi(T)$ | $\\dot\\varphi(T)$ | $x(T)$ | $\\dot x(T)$ | $\\max\\lvert x(t)\\rvert$ | $Cr$ |
|---|---|---|---|---|---|---|
${row('A', A)}
${row('B', B)}

**А.** Обчисліть $f_{OF}$ для кожного набору. **Б.** Який набір кращий і чому?`;
      const expl = (n, c, e) => `**${n}:** ` + (e.inside ? `усі кінцеві відхилення $\\le0{,}005$ → $P_{goal}=0$` : `є відхилення $>0{,}005$ → $P_{goal}=10^{10}\\sqrt{${c.fin.filter(t => t).map(t => '(' + k(t) + ')^2').join('+')}}=${sci(e.Pg)}$`) +
        `; ` + (e.Px ? `$\\max|x|=${k(c.mx)}>${k(xmax)}$ → $P_x=10^4\\cdot${k(round(c.mx - xmax, 6))}=${k(e.Px)}$` : `$\\max|x|=${k(c.mx)}\\le${k(xmax)}$ → $P_x=0$`) + `; $f_{OF}=${sci(e.Pg)}+${k(e.Px)}+${k(c.Cr)}${e.Pg ? '\\approx ' + sci(e.Pg) : '=' + k(e.f)}$.`;
      const fs = e => e.Pg ? '\\approx ' + sci(e.Pg) : '=' + k(e.f);
      const better = eA.f < eB.f ? 'A' : (eB.f < eA.f ? 'B' : null);
      const steps = [expl('A', A, eA), expl('B', B, eB),
        better ? `Кращий набір **${better}** — менше $f_{OF}$. Штрафи на порядки більші за $Cr$, тому спершу оптимайзер «вчиться» виконувати крайові умови й обмеження, і лише потім зменшує $Cr$ (потужність).`
               : `Значення однакові — набори рівноцінні за цим критерієм.`];
      return {prompt, steps, answer: `$f_{OF}(A)${fs(eA)}$, $f_{OF}(B)${fs(eB)}$; кращий — ${better || 'обидва однакові'}`,
        check: {type: 'fof', xmax, A, B, fA: eA.f, fB: eB.f, better}};
    }
  };

  // 21. Розміри матриць і порядок
  G.dims = {
    title: 'Порядок системи, розміри матриць A, B, C, D', lecture: 2, method: 'm-models',
    make(R) {
      const n = R.int(2, 6), m = R.int(1, 3), p = R.int(1, 3);
      const prompt = `Модель робота має $n=${n}$ змінних стану, $m=${m}$ ${m === 1 ? 'керування' : 'керувань'} і $p=${p}$ ${p === 1 ? 'вимірюваний вихід' : 'вимірюваних виходи'}. Вкажіть розміри матриць $A,B,C,D$, порядок системи та розміри матриць керованості й спостережуваності. Скільки полюсів має кожна передавальна функція «вхід $j$ → вихід $i$» (без скорочень)?`;
      const steps = [
        `$A$: $${n}\\times${n}$; $B$: $${n}\\times${m}$; $C$: $${p}\\times${n}$; $D$: $${p}\\times${m}$.`,
        `Порядок $n=${n}$ (розмір вектора стану = степінь $\\det(sI-A)$).`,
        `$C_0=[B,AB,\\dots,A^{n-1}B]$: $${n}\\times${n * m}$; $Q_0=[C;CA;\\dots;CA^{n-1}]$: $${n * p}\\times${n}$. Умови: ранг кожної $=n=${n}$.`,
        `Кожна з ${m * p} передавальних функцій має знаменник $\\det(sI-A)$ степеня ${n} → ${n} полюсів (якщо немає скорочень).`
      ];
      return {prompt, steps, answer: `$A$: $${n}\\times${n}$, $B$: $${n}\\times${m}$, $C$: $${p}\\times${n}$, $D$: $${p}\\times${m}$`, check: {type: 'dims', n, m, p}};
    }
  };

  const list = Object.keys(G).map(id => ({id, ...G[id]}));
  function make(id, seed) {
    const g = G[id];
    const R = rng(seed);
    const out = g.make(R), fix = s => typeof s === 'string' ? s.replace(/--(?=\d)/g, '+') : s;
    out.steps = out.steps.map(fix); out.answer = fix(out.answer);
    return {id, seed, title: g.title, lecture: g.lecture, method: g.method, ...out};
  }
  const API = {list, make, rng, util: {poly, mat, k, f, round, hurwitzMatrix, minors, rank, dijkstra}};
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GEN = API;
})(typeof window !== 'undefined' ? window : globalThis);
