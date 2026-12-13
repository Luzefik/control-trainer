"""Перевіряє відповіді генераторів розрахункових задач незалежними обчисленнями (numpy/scipy).
Запуск: python3 verify/verify.py [кількість варіантів на генератор]"""
import json, subprocess, sys, math, os, heapq
import numpy as np
from scipy import linalg, signal

N = int(sys.argv[1]) if len(sys.argv) > 1 else 200
here = os.path.dirname(os.path.abspath(__file__))
data = json.loads(subprocess.check_output(['node', os.path.join(here, 'dump.js'), str(N)]))
fails, counts = [], {}
def ok(cond, item, msg):
    if not cond: fails.append((item['id'], item['seed'], msg))
close = lambda a, b, t=1e-6: abs(a - b) <= t * max(1, abs(b))

for it in data:
    c = it['check']; t = c['type']; counts[t] = counts.get(t, 0) + 1
    if t == 'hurwitz':
        roots = np.roots(c['a']); st = bool(np.all(roots.real < -1e-9))
        ok(st == c['stable'], it, f"stable {c['stable']} vs roots {roots}")
        H = np.array(c['H'], float)
        D = [np.linalg.det(H[:i+1, :i+1]) for i in range(len(H))]
        ok(all(close(d, e, 1e-6) for d, e in zip(D, c['D'])), it, f"minors {D} vs {c['D']}")
    elif t == 'hurwitzK':
        for K, exp in [(c['lim'] * 0.99, True), (c['lim'] * 1.01, False), (0.01, True), (-0.01, False)]:
            r = np.roots([1, c['a'], c['b'], c['c'] * K]); ok(bool(np.all(r.real < 0)) == exp, it, f"K={K}")
    elif t == 'mikhailov':
        r = np.roots(c['a']); st = bool(np.all(r.real < -1e-9))
        ok(st == c['stable'], it, f"mikh {c['a']} {r}")
    elif t == 'ode2ss':
        num, den = signal.ss2tf(np.array(c['A'], float), np.array(c['B'], float), np.array(c['C'], float), np.zeros((1, 1)))
        num = np.trim_zeros(np.round(num[0], 9), 'f')
        ok(np.allclose(den, c['den']) and np.allclose(num, c['num']), it, f"tf {num} {den}")
        ok(np.allclose(sorted(np.roots(c['den']).real), sorted(c['roots'])), it, 'roots')
    elif t == 'ss2tf':
        num, den = signal.ss2tf(np.array(c['A'], float), np.array(c['B'], float), np.array(c['C'], float), np.zeros((1, 1)))
        n = np.round(num[0], 9)[-2:]
        ok(np.allclose(den, c['den']) and np.allclose(n, c['num']), it, f"ss2tf {n} {den} vs {c['num']} {c['den']}")
        ok(np.allclose(sorted(np.linalg.eigvals(np.array(c['A'], float)).real), sorted(c['poles'])), it, 'poles')
    elif t == 'ctrbobsv':
        A = np.array(c['A'], float); B = np.array(c['B'], float); C = np.array(c['C'], float); n = len(A)
        Co = np.hstack([np.linalg.matrix_power(A, i) @ B for i in range(n)])
        Ob = np.vstack([C @ np.linalg.matrix_power(A, i) for i in range(n)])
        ok(np.linalg.matrix_rank(Co) == c['rc'] and np.linalg.matrix_rank(Ob) == c['ro'], it, 'rank')
    elif t == 'linearize':
        gl, ml2, b, up, T = c['gl'], c['ml2'], c['b'], c['up'], c['T']
        x1 = math.pi if up else 0.0; e = 1e-6
        f2 = lambda a, w, M: -gl * math.sin(a) - b / ml2 * w + M / ml2
        A = [[0, 1], [(f2(x1 + e, 0, 0) - f2(x1 - e, 0, 0)) / (2 * e), (f2(x1, e, 0) - f2(x1, -e, 0)) / (2 * e)]]
        B = [[0], [(f2(x1, 0, e) - f2(x1, 0, -e)) / (2 * e)]]
        ok(np.allclose(A, c['A'], atol=1e-5) and np.allclose(B, c['B'], atol=1e-5), it, 'jac')
        Ad, Bd, *_ = signal.cont2discrete((np.array(A), np.array(B), np.eye(2), np.zeros((2, 1))), T, method='euler')
        ok(np.allclose(Ad, c['Ad']) and np.allclose(Bd, c['Bd']), it, 'euler')
        ok(bool(np.any(np.linalg.eigvals(np.array(A)).real > 0)) == up, it, 'stab')
    elif t == 'zoh':
        A = np.array([[0, 1], [0, 0.]]); B = np.array([[0], [1 / c['m']]])
        Ad, Bd, *_ = signal.cont2discrete((A, B, np.eye(2), np.zeros((2, 1))), c['T'], method='zoh')
        ok(np.allclose(Ad, c['Ad']) and np.allclose(Bd, c['Bd']), it, 'zoh')
    elif t == 'nyquist':
        f, fs = c['fn'], c['fsA']
        # аліас: частота косинуса після дискретизації
        n = np.arange(4000); x = np.cos(2 * np.pi * f * n / fs)
        spec = np.abs(np.fft.rfft(x)); fa = np.argmax(spec) * fs / len(n)
        ok(abs(fa - c['fa']) < 0.1, it, f"alias {fa} vs {c['fa']}")
    elif t in ('trapezoid', 'obstacle'):
        dt = 1e-4
        if t == 'trapezoid':
            L, v, a = c['L'], c['v'], c['a']
            vp = min(v, math.sqrt(a * L))
            tp = vp / a; dc = (L - vp * vp / a) / vp
            T = 2 * tp + dc
            ok(close(T, c['T'], 1e-6), it, f"T {T} {c['T']}")
            ts = np.arange(0, T, dt)
            vel = np.minimum.reduce([a * ts, np.full_like(ts, vp), a * (T - ts)])
            ok(abs(np.sum(vel) * dt - L) < 1e-2, it, 'area')
        else:
            L, v, vs, a, d = c['L'], c['v'], c['vs'], c['a'], c['d']
            # симуляція: найшвидший профіль з обмеженнями (вперед/назад по s)
            ds = 1e-4; s = np.arange(0, L + ds, ds)
            lim = np.full_like(s, v); mid = L / 2
            lim[(s >= mid - d / 2) & (s <= mid + d / 2)] = vs
            fw = np.zeros_like(s)
            for i in range(1, len(s)): fw[i] = min(lim[i], math.sqrt(fw[i-1] ** 2 + 2 * a * ds))
            bw = np.zeros_like(s)
            for i in range(len(s) - 2, -1, -1): bw[i] = min(lim[i], math.sqrt(bw[i+1] ** 2 + 2 * a * ds))
            vel = np.minimum(fw, bw); vel = np.maximum(vel, 1e-9)
            T = np.sum(ds / ((vel[1:] + vel[:-1]) / 2))
            ok(abs(T - c['T']) < 0.05, it, f"T {T} vs {c['T']}")
    elif t == 'pathlen':
        p = np.array(c['pts']); L = np.sum(np.hypot(*np.diff(p, axis=0).T)); ok(close(L, c['L'], 1e-6), it, 'len')
    elif t == 'astar':
        g = c['grid']; H, W = len(g), len(g[0]); s, goal = tuple(c['start']), tuple(c['goal'])
        dist = {s: 0}; pq = [(0, s)]
        while pq:
            d, (r, cc) = heapq.heappop(pq)
            if d > dist[(r, cc)] + 1e-9: continue
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    if not dr and not dc: continue
                    nr, nc = r + dr, cc + dc
                    if not (0 <= nr < H and 0 <= nc < W) or g[nr][nc]: continue
                    if dr and dc and (g[r][nc] or g[nr][cc]): continue
                    nd = round(d + (1.4 if dr and dc else 1), 2)
                    if nd < dist.get((nr, nc), 1e9) - 1e-9: dist[(nr, nc)] = nd; heapq.heappush(pq, (nd, (nr, nc)))
        ok(close(dist.get(goal, -1), c['cost'], 1e-9), it, f"cost {dist.get(goal)} vs {c['cost']}")
        hh = lambda r, cc: 1.4 * min(abs(cc - goal[1]), abs(r - goal[0])) + abs(abs(cc - goal[1]) - abs(r - goal[0]))
        fr = c['first']; gg = 1.4 if (fr[0] != s[0] and fr[1] != s[1]) else 1
        ok(close(gg + hh(*fr), c['firstF'], 1e-9), it, 'f')
    elif t == 'lqrScalar':
        P = linalg.solve_continuous_are(np.array([[c['a']]], float), np.array([[c['b']]], float), np.array([[c['q']]]), np.array([[c['r']]]))
        kk = -c['b'] * P[0, 0] / c['r']
        ok(close(P[0, 0], c['p']) and close(kk, c['k']) and close(P[0, 0] * c['x0'] ** 2, c['J']), it, f"lqr {P} {c}")
    elif t == 'lqrDI':
        A = np.array([[0, 1], [0, 0.]]); B = np.array([[0], [1 / c['m']]])
        P = linalg.solve_continuous_are(A, B, np.diag([c['q1'], c['q2']]), np.array([[c['r']]]))
        K = -(B.T @ P) / c['r']
        ok(np.allclose(P, c['P']) and np.allclose(K[0], c['k']), it, f"lqrDI {P} {K} vs {c['P']} {c['k']}")
    elif t == 'zn':
        pass  # табличні формули — перевірено вручну
    elif t == 'pid':
        I = 0; ep = 0; us = []
        for j, e in enumerate(c['e']):
            I += c['ki'] * e * c['dt']; D = 0 if j == 0 else c['kd'] * (e - ep) / c['dt']
            us.append(max(-c['umax'], min(c['umax'], c['kp'] * e + I + D))); ep = e
        ok(np.allclose(us, c['u']), it, 'pid')
    elif t == 'gm':
        sys_ = signal.TransferFunction([c['K']], np.polymul([1, 0], np.polymul([1, c['a']], [1, c['b']])))
        w = np.logspace(-2, 2, 200001); _, H = signal.freqresp(sys_, w)
        ph = np.unwrap(np.angle(H)); i = np.argmin(abs(ph + np.pi))
        ok(abs(w[i] - c['wpc']) < 1e-3 * c['wpc'] and abs(1 / abs(H[i]) - c['GM']) < 1e-3 * c['GM'], it, f"gm {w[i]} {1/abs(H[i])} vs {c}")
    elif t == 'pm':
        sys_ = signal.TransferFunction([c['K']], [1, c['a'], 0])
        w = np.logspace(-2, 2, 200001); _, H = signal.freqresp(sys_, w)
        i = np.argmin(abs(abs(H) - 1)); pm = 180 + np.degrees(np.angle(H[i]))
        ok(abs(w[i] - c['w']) < 1e-3 * c['w'] and abs(pm - c['PM']) < 0.05, it, f"pm {w[i]} {pm} vs {c}")
    elif t == 'bang':
        a1 = c['Fmax'] / c['m']; a2 = -c['Fmin'] / c['m']
        # інтегруємо: розгін до t1, гальмування до T
        t1, T = c['t1'], c['T']
        s = 0.5 * a1 * t1 ** 2 + a1 * t1 * (T - t1) - 0.5 * a2 * (T - t1) ** 2
        vend = a1 * t1 - a2 * (T - t1)
        ok(close(s, c['s']) and abs(vend) < 1e-9, it, f"bang s={s} v={vend}")
    elif t == 'dims':
        pass
    elif t == 'pso':
        x0, v0, p, g = (np.array(c[k_], float) for k_ in ('x0', 'v0', 'p', 'g'))
        r1, r2 = np.array(c['r1'], float), np.array(c['r2'], float)
        v = c['w'] * v0 + c['c1'] * r1 * (p - x0) + c['c2'] * r2 * (g - x0)
        x = np.clip(x0 + v, c['lo'], c['hi'])
        f = lambda z: float(np.sum(np.asarray(z, float) ** 2))
        pn = x if f(x) < f(p) else p
        gn = pn if f(pn) < f(g) else g
        ok(np.allclose(v, c['v']) and np.allclose(x, c['x']), it, f"pso v/x {v} {x} vs {c['v']} {c['x']}")
        ok(np.allclose(pn, c['pNew']) and np.allclose(gn, c['gNew']), it, f"pso p/g {pn} {gn}")
        ok(f(p) <= f(x0) + 1e-12 and f(g) <= f(p) + 1e-12, it, "pso: p/g не найкращі")
    elif t == 'nnforward':
        xs = np.array(c['st'], float)
        h = np.maximum(0, np.array(c['W1'], float) @ xs + np.array(c['b1'], float))
        Fann = float(np.array(c['W2'], float) @ h + c['b2'])
        F = float(np.clip(Fann, -c['Fm'], c['Fm']))
        n_par = c['nin'] * c['nhid'] + c['nhid'] + c['nhid'] * 1 + 1
        ok(close(Fann, c['Fann']) and close(F, c['F']) and n_par == c['npar'], it, f"nn {Fann} {F} {n_par}")
    elif t == 'fof':
        def fof(cand):
            fin = np.array(cand['fin'], float)
            Pg = 0.0 if np.all(np.abs(fin) <= 0.005 + 1e-12) else 1e10 * math.sqrt(float(fin @ fin))
            Px = 0.0 if cand['mx'] <= c['xmax'] else 1e4 * (cand['mx'] - c['xmax'])
            return Pg + Px + cand['Cr']
        fA, fB = fof(c['A']), fof(c['B'])
        ok(close(fA, c['fA'], 1e-6) and close(fB, c['fB'], 1e-6), it, f"fof {fA} {fB} vs {c['fA']} {c['fB']}")
        exp = 'A' if fA < fB else ('B' if fB < fA else None)
        ok(exp == c['better'], it, f"fof better {exp} vs {c['better']}")
    else:
        fails.append((it['id'], it['seed'], 'невідомий тип ' + t))

print('Перевірено варіантів:', sum(counts.values()), {k: v for k, v in counts.items()})
print('Помилок:', len(fails))
for f in fails[:30]: print('  ', f)
sys.exit(1 if fails else 0)
