"""Схеми до RRT, RRT*, RRT-Connect -> js/figs.js. Усі точки, вартості й перетини обчислюються, а не малюються на око."""
import json, math, os, random
d = math.dist
def step(a, b, s): L = d(a, b); return b if L <= s else (a[0]+(b[0]-a[0])*s/L, a[1]+(b[1]-a[1])*s/L)
def segd(a, b, c):
    L = d(a, b)**2; t = max(0, min(1, ((c[0]-a[0])*(b[0]-a[0])+(c[1]-a[1])*(b[1]-a[1]))/L)); return d(c, (a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])))
K, H = 27, 7
X = lambda p: f'{p[0]*K:.1f}'; Y = lambda p: f'{(H-p[1])*K:.1f}'
def line(a, b, c=''): return f'<path class="{c}" d="M{X(a)} {Y(a)}L{X(b)} {Y(b)}"/>'
def dot(p, c='', r=4): return f'<circle class="{c}" cx="{X(p)}" cy="{Y(p)}" r="{r}"/>'
def txt(p, s, dx=7, dy=-7, a='start', c=''): return f'<text class="{c}" x="{p[0]*K+dx:.1f}" y="{(H-p[1])*K+dy:.1f}" text-anchor="{a}">{s}</text>'
def obs(c, r): return f'<circle class="ob" cx="{X(c)}" cy="{Y(c)}" r="{r*K:.1f}"/>'
def cross(p): x, y = float(X(p)), float(Y(p)); return f'<path class="bad" d="M{x-6:.1f} {y-6:.1f}l12 12m0 -12l-12 12"/>'
def fig(body, cap, n): return f'<figure><svg viewBox="0 0 {10*K} {H*K}" role="img" aria-label="{cap}">{body}</svg><figcaption><b>{n}.</b> {cap}</figcaption></figure>'
def wrap(fs): return '<div class="rrt">' + ''.join(fs) + '</div>'
mid = lambda a, b: ((a[0]+b[0])/2, (a[1]+b[1])/2)
F = {}

# ---------- RRT ----------
st = 1.8; S, A, B, C, G, O, r = (1, 1), (2.6, 1.7), (3.2, 3.4), (4.3, 1.2), (9, 5.6), (4.95, 3.4), .8
T = {A: S, B: A, C: A}
for k, v in T.items(): assert d(k, v) <= st+.01 and segd(k, v, O) > r
def tree(T, root, c='tr'): return ''.join(line(k, v, c) for k, v in T.items()) + ''.join(dot(p) for p in T) + dot(root, 'st', 5)
base = obs(O, r) + tree(T, S) + txt(S, 'start', -4, 17) + dot(G, 'go', 5) + txt(G, 'goal', 0, -9, 'middle')
Rn = (7.8, 2.4); assert min([S, A, B, C], key=lambda p: d(p, Rn)) == C
D = step(C, Rn, st); assert segd(C, D, O) > r
R2 = (6.3, 3.7); assert min([S, A, B, C], key=lambda p: d(p, R2)) == B
D2 = step(B, R2, st); assert segd(B, D2, O) < r
E1, F1 = (7.3, 3.0), (8.1, 4.5); T4 = {**T, D: C, E1: D, F1: E1}
for k, v in T4.items(): assert d(k, v) <= st+.01 and segd(k, v, O) > r
assert d(F1, G) < st
path = [G, F1, E1, D, C, A, S]
F['rrt'] = wrap([
 fig(base + line(C, Rn, 'ds') + dot(Rn, 'rn') + txt(Rn, 'q_rand', 0, -9, 'middle') + dot(C, 'hi', 5) + txt(C, 'q_nearest', 0, 18, 'middle'), 'Випала q_rand. Найближча до неї вершина дерева — q_nearest.', 1),
 fig(base + line(D, Rn, 'ds') + line(C, D, 'nw') + dot(Rn, 'rn') + txt(Rn, 'q_rand', 0, -9, 'middle') + dot(D, 'nwd', 5) + txt(D, 'q_new', 4, -9, 'middle') + txt(mid(C, D), 'step_size', 8, 19, 'middle', 'sm'), 'Від q_nearest роблять один крок step_size у бік q_rand. Відрізок вільний, тому q_new додають.', 2),
 fig(base + line(D2, R2, 'ds') + line(B, D2, 'bl') + dot(R2, 'rn') + txt(R2, 'q_rand', 4, -9) + cross(D2) + txt(B, 'q_nearest', -2, -9, 'middle'), 'Інший випадок: відрізок перетинає перешкоду. Точку відкидають, дерево не змінюється.', 3),
 fig(obs(O, r) + tree(T4, S) + ''.join(line(a, b, 'pt') for a, b in zip(path, path[1:])) + ''.join(dot(p) for p in path[1:-1]) + dot(S, 'st', 5) + dot(G, 'go', 5) + txt(S, 'start', -4, 17) + txt(G, 'goal', 0, -9, 'middle'), 'До цілі менше ніж step_size, тому її приєднують. Шлях читають від цілі по батьках.', 4)])

# ---------- RRT* ----------
S, P, R, N, Kk = (1, 1), (3, 1.4), (3.2, 3.2), (4.6, 3.9), (6.5, 4.0); r = 2.5
par = {P: S, R: P, N: R, Kk: N}; c = {S: 0}
for k in (P, R, N, Kk): c[k] = c[par[k]] + d(k, par[k])
Q, Rn = (5.0, 2.6), (5.2, 1.95)
assert min(c, key=lambda p: d(p, Rn)) == N and abs((Q[0]-N[0])*(Rn[1]-N[1])-(Q[1]-N[1])*(Rn[0]-N[0])) < 1e-9
near = [p for p in c if d(p, Q) <= r]; assert set(near) == {P, R, N, Kk}
via = {p: c[p]+d(p, Q) for p in near}; best = min(via, key=via.get); assert best == P
cq = via[P]; rew = [p for p in near if cq+d(p, Q) < c[p]-1e-9]; assert rew == [Kk]
n1 = lambda x: f'{x:.1f}'.replace('.', ',')
name = {P: 'P', R: 'R', N: 'N', Kk: 'K'}; off = {P: (-4, 19, 'middle'), R: (-9, -6, 'end'), N: (-2, -10, 'middle'), Kk: (8, -6, 'start')}
lab = lambda skip=(), cc=c: ''.join(txt(p, f'{name[p]}: {n1(cc[p])}', *off[p]) for p in name if p not in skip)
base = tree(par, S) + txt(S, 'start', -4, 17)
F['rrtstar'] = wrap([
 fig(base + lab() + line(N, Q, 'nw') + line(Q, Rn, 'ds') + dot(Rn, 'rn') + txt(Rn, 'q_rand', 8, 12) + dot(Q, 'nwd', 5) + txt(Q, 'q_new', 9, 3), 'Як у RRT: найближча вершина N, крок до q_new. Числа біля вершин — довжина шляху від старту.', 1),
 fig(f'<circle class="rad" cx="{X(Q)}" cy="{Y(Q)}" r="{r*K:.1f}"/>' + base + ''.join(dot(p, 'hi', 5) for p in near) + lab() + dot(Q, 'nwd', 5) + txt(Q, 'q_new', 9, 3), 'Усі вершини в радіусі r навколо q_new — кандидати: P, R, N, K.', 2),
 fig(base + ''.join(line(p, Q, 'ds') for p in (R, N)) + line(P, Q, 'nw') + lab() + dot(Q, 'nwd', 5) + txt(Q, f'q_new: {n1(cq)}', 9, 8), f'Вибір батька: через N {n1(via[N])}, через R {n1(via[R])}, через P {n1(via[P])}. Найкоротше через P.', 3),
 fig(tree({k: v for k, v in par.items() if k != Kk}, S) + txt(S, 'start', -4, 17) + line(N, Kk, 'bl') + cross(mid(N, Kk)) + line(P, Q, 'tr') + line(Q, Kk, 'nw') + lab((Kk,)) + dot(Q, 'nwd', 5) + txt(Q, f'q_new: {n1(cq)}', 9, 8) + dot(Kk, 'hi', 5) + txt(Kk, f'K: {n1(cq+d(Q, Kk))}', 8, -6), f'Перепідключення: до K через q_new {n1(cq+d(Q, Kk))} замість {n1(c[Kk])}. Старе ребро N–K видаляють.', 4)])
print('RRT*: c', {name.get(k, 'S'): round(v, 2) for k, v in c.items()}, 'via', {name[k]: round(v, 2) for k, v in via.items()}, 'K new', round(cq+d(Q, Kk), 2))

# ---------- RRT-Connect ----------
st = 1.6; S, A, G, Hh, Rn = (1, 1), (2.4, 1.7), (8.7, 5.6), (7.4, 4.8), (5.6, 1.9)
assert min([S, A], key=lambda p: d(p, Rn)) == A; Q = step(A, Rn, st)
assert min([G, Hh], key=lambda p: d(p, Q)) == Hh
q1 = step(Hh, Q, st); q2 = step(q1, Q, st); assert d(q1, Q) > st and d(q2, Q) <= st
O, r = (4.2, 5.2), .9
for a, b in ((Hh, q1), (q1, q2), (q2, Q), (A, Q)): assert segd(a, b, O) > r
O2, r2 = mid(q1, q2), .5; assert segd(Hh, q1, O2) > r2 > segd(q1, q2, O2)
def two(o): return o + tree({A: S}, S) + tree({Hh: G}, G, 'tr g').replace('class="st"', 'class="go"') + txt(S, 'start', -4, 17) + txt(G, 'goal', 0, -9, 'middle')
o1 = obs(O, r)
F['rrtconnect'] = wrap([
 fig(two(o1) + line(A, Q, 'nw') + line(Q, Rn, 'ds') + dot(Rn, 'rn') + txt(Rn, 'q_rand', 8, 4) + dot(Q, 'nwd', 5) + txt(Q, 'q_new', -2, 19, 'middle'), 'EXTEND: дерево T_start робить один крок до q_rand і отримує q_new.', 1),
 fig(two(o1) + line(A, Q, 'tr') + line(q2, Q, 'ds') + line(Hh, q1, 'nw') + line(q1, q2, 'nw') + dot(q1) + dot(q2) + dot(Q, 'nwd', 5) + txt(Q, 'q_new', -2, 19, 'middle') + txt(Hh, 'q_near', 6, 17) + txt(q1, 'ADVANCED', 9, 8, 'start', 'sm') + txt(q2, 'ADVANCED', 9, 8, 'start', 'sm'), 'CONNECT: T_goal крокує до q_new стільки разів, скільки зможе.', 2),
 fig(two(o1) + ''.join(line(a, b, 'pt') for a, b in ((S, A), (A, Q), (Q, q2), (q2, q1), (q1, Hh), (Hh, G))) + ''.join(dot(p) for p in (A, q1, q2, Hh)) + dot(S, 'st', 5) + dot(G, 'go', 5) + dot(Q, 'nwd', 5) + txt(Q, 'REACHED', 8, 16), 'REACHED: q_new досягнуто. Шлях — від точки зустрічі по батьках до start і до goal.', 3),
 fig(two(obs(O2, r2)) + line(A, Q, 'tr') + line(Hh, q1, 'nw') + line(q1, q2, 'bl') + cross(O2) + dot(q1) + dot(Q, 'nwd', 5) + txt(Q, 'q_new', -2, 19, 'middle') + txt(O2, 'TRAPPED', 19, 12), 'TRAPPED: наступний крок перетинає перешкоду. Дерева міняються ролями, цикл повторюють.', 4)])

# ---------- справжній запуск у середовищі слайдів 17–19 ----------
Rect = [(2, 2, 3, 2.5), (2.5, 2, 3, 4)]; S, G = (1., 1.), (5., 5.); st = .3
def free(a, b):
    n = max(2, int(d(a, b)/.01))
    return not any(x0 <= a[0]+(b[0]-a[0])*i/n <= x1 and y0 <= a[1]+(b[1]-a[1])*i/n <= y1 for i in range(n+1) for x0, y0, x1, y1 in Rect)
def rnd(): return (random.uniform(.5, 5.5), random.uniform(.5, 5.5))
def back(par, p):
    o = [p]
    while par[p] is not None: p = par[p]; o.append(p)
    return o
L = lambda p: sum(d(a, b) for a, b in zip(p, p[1:]))
def rrt(star=False, N=1500, r=.7):
    par, c, kids = {S: None}, {S: 0}, {S: set()}
    for it in range(1, N+1):
        q = rnd(); m = min(par, key=lambda p: d(p, q)); n = step(m, q, st)
        if n in par or not free(m, n): continue
        if star:
            nb = [p for p in par if d(p, n) <= r and free(p, n)]
            m = min(nb, key=lambda p: c[p]+d(p, n))
        par[n], c[n], kids[n] = m, c[m]+d(m, n), set(); kids[m].add(n)
        if star:
            for p in nb:
                if c[n]+d(n, p) < c[p]-1e-9:
                    kids[par[p]].discard(p); par[p] = n; kids[n].add(p); df = c[p]-c[n]-d(n, p); q = [p]
                    while q: u = q.pop(); c[u] -= df; q += kids[u]
        elif d(n, G) < st and free(n, G): par[G] = n; return par, back(par, G), it
    e = min((p for p in par if d(p, G) < st and free(p, G)), key=lambda p: c[p]+d(p, G)); par[G] = e
    return par, back(par, G), N
def connect():
    Ta, Tb = {S: None}, {G: None}
    for it in range(1, 9999):
        q = rnd(); m = min(Ta, key=lambda p: d(p, q)); n = step(m, q, st)
        if n not in Ta and free(m, n):
            Ta[n] = m; k = min(Tb, key=lambda p: d(p, n))
            while k != n:
                z = step(k, n, st)
                if not free(k, z): break
                if z not in Tb: Tb[z] = k
                k = z
            else:
                a, b = back(Ta, n), back(Tb, n)
                return Ta, Tb, a[::-1]+b[1:], it
        Ta, Tb = Tb, Ta
k = 44; px = lambda p: f'{(p[0]-.5)*k:.1f} {(5.5-p[1])*k:.1f}'
def run(trees, path, cap, n):
    b = ''.join(f'<rect class="ob" x="{(x0-.5)*k:.1f}" y="{(5.5-y1)*k:.1f}" width="{(x1-x0)*k:.1f}" height="{(y1-y0)*k:.1f}"/>' for x0, y0, x1, y1 in Rect)
    for i, t in enumerate(trees): b += f'<path class="tr thin{" g" if i else ""}" d="' + ''.join(f'M{px(a)}L{px(p)}' for a, p in t.items() if p) + '"/>'
    b += '<path class="pt" d="M' + 'L'.join(px(p) for p in path) + '"/>'
    for p, c in ((S, 'st'), (G, 'go')): x, y = px(p).split(); b += f'<circle class="{c}" cx="{x}" cy="{y}" r="5"/>'
    return f'<figure><svg viewBox="0 0 220 220" role="img" aria-label="{cap}">{b}</svg><figcaption><b>{n}.</b> {cap}</figcaption></figure>'
def chk(p): assert p[0] in (S, G) and p[-1] in (S, G) and all(free(a, b) for a, b in zip(p, p[1:]))
import statistics as sm
res = {'rrt': [], 'star': [], 'con': []}
for s in range(30):
    random.seed(s); _, p, i = rrt(); chk(p); res['rrt'].append((L(p), i))
    random.seed(s); _, _, p, i = connect(); chk(p); res['con'].append((L(p), i))
for s in range(8): random.seed(s); _, p, i = rrt(True); chk(p); res['star'].append((L(p), i))
for q, v in res.items(): print(q, 'медіана довжини %.2f, ітерацій %d' % (sm.median(x[0] for x in v), sm.median(x[1] for x in v)))
pick = lambda v: min(range(len(v)), key=lambda i: abs(v[i][1]-sm.median(x[1] for x in v)))
a, b = pick(res['rrt']), pick(res['con'])
random.seed(a); t1, p1, i1 = rrt(); random.seed(b); ta, tb, p3, i3 = connect(); random.seed(0); t2, p2, i2 = rrt(True)
if S not in ta or ta[S] is not None: ta, tb = tb, ta
f = lambda x: f'{x:.2f}'.replace('.', ',')
F['rrtrun'] = wrap([run([t1], p1, f'{i1} ітерацій, довжина {f(L(p1))}', 'RRT'), run([t2], p2, f'{i2} ітерацій, довжина {f(L(p2))}', 'RRT*'), run([ta, tb], p3, f'{i3} ітерацій, довжина {f(L(p3))}', 'RRT-Connect')])
print([(i1, L(p1)), (i2, L(p2)), (i3, L(p3))])
here = os.path.dirname(os.path.abspath(__file__))
open(os.path.join(here, '../js/figs.js'), 'w', encoding='utf8').write('/* Згенеровано tools/rrt_figs.py. Вставка в Markdown: рядок «!fig назва». */\nwindow.FIGS = ' + json.dumps(F, ensure_ascii=False, indent=0) + ';\n')
