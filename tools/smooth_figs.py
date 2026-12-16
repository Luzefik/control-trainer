"""Схеми до смузерів (лекція 8) -> js/figs-smooth.js. Криві обчислюються: природний сплайн, оптимізація вузлів, фільтр Савицького–Голея."""
import json, math, os, random
W, Hh = 270, 189
def solve(A, b):
    n = len(b); M = [r[:]+[v] for r, v in zip(A, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda k: abs(M[k][i])); M[i], M[p] = M[p], M[i]
        for k in range(n):
            if k != i: f = M[k][i]/M[i][i]; M[k] = [a-f*c for a, c in zip(M[k], M[i])]
    return [M[i][n]/M[i][i] for i in range(n)]
def natural(t, y):
    n = len(t)-1; h = [t[i+1]-t[i] for i in range(n)]; A = [[0.]*(n+1) for _ in t]; b = [0.]*(n+1); A[0][0] = A[n][n] = 1
    for i in range(1, n): A[i][i-1], A[i][i], A[i][i+1] = h[i-1], 2*(h[i-1]+h[i]), h[i]; b[i] = 6*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1])
    m = solve(A, b); return [(y[i], (y[i+1]-y[i])/h[i]-h[i]*(2*m[i]+m[i+1])/6, m[i]/2, (m[i+1]-m[i])/6/h[i]) for i in range(n)]
def ev(t, C, s, k=0):
    i = max(j for j in range(len(C)) if t[j] <= s+1e-12); u = s-t[i]; a, b, c, d = C[i]
    return [a+b*u+c*u*u+d*u**3, b+2*c*u+3*d*u*u, 2*c+6*d*u][k]
def curve(P, N=24):  # параметричний сплайн за довжиною ламаної
    t = [0.]
    for a, b in zip(P, P[1:]): t.append(t[-1]+math.dist(a, b))
    X, Y = natural(t, [p[0] for p in P]), natural(t, [p[1] for p in P])
    return [[(ev(t, X, t[i]+(t[i+1]-t[i])*k/N) if k < N else P[i+1][0], ev(t, Y, t[i]+(t[i+1]-t[i])*k/N) if k < N else P[i+1][1]) for k in range(N+1)] for i in range(len(P)-1)]
L = lambda q: sum(math.dist(a, b) for a, b in zip(q, q[1:]))
class V:
    def __init__(s, x0, x1, y0, y1, pad=14, box=None): s.r = (x0, x1, y0, y1); s.p = pad; s.box = box or (0, 0, W, Hh)
    def xy(s, p): a, b, w, h = s.box; x0, x1, y0, y1 = s.r; return a+s.p+(p[0]-x0)/(x1-x0)*(w-2*s.p), b+h-s.p-(p[1]-y0)/(y1-y0)*(h-2*s.p)
    def pl(s, q, c): return f'<path class="{c}" d="M'+'L'.join('%.1f %.1f' % s.xy(p) for p in q)+'"/>'
    def dot(s, p, c='', r=4): return '<circle class="%s" cx="%.1f" cy="%.1f" r="%s"/>' % (c, *s.xy(p), r)
    def tx(s, p, t, dx=0, dy=-8, a='middle', c=''): x, y = s.xy(p); return f'<text class="{c}" x="{x+dx:.1f}" y="{y+dy:.1f}" text-anchor="{a}">{t}</text>'
    def rect(s, x0, y0, x1, y1, c='ob'): a, b = s.xy((x0, y1)); e, f = s.xy((x1, y0)); return f'<rect class="{c}" x="{a:.1f}" y="{b:.1f}" width="{e-a:.1f}" height="{f-b:.1f}"/>'
def fig(b, cap, n): return f'<figure><svg viewBox="0 0 {W} {Hh}" role="img" aria-label="{cap}">{b}</svg><figcaption><b>{n}.</b> {cap}</figcaption></figure>'
wrap = lambda fs: '<div class="rrt">'+''.join(fs)+'</div>'
com = lambda x, k=2: f'{x:.{k}f}'.replace('.', ',')
F = {}

# ---------- сплайн ----------
P = [(0, .6), (1.6, 3.1), (3.4, 1.3), (5.2, 3.6), (7, 3.0)]; v = V(0, 7, 0, 4.4, 20); cs = curve(P)
kn = ''.join(v.dot(p) for p in P)
t3, y3 = [0, 1, 2], [0, 2, 1]; C = natural(t3, y3)
for a, b in zip(C[0]+C[1], (0, 2.75, 0, -.75, 2, .5, -2.25, .75)): assert abs(a-b) < 1e-12
T = [i/40 for i in range(81)]; rows = ''
for k, (nm, y0, y1) in enumerate((('S', 0, 2.4), ("S′", -2.2, 3), ("S″", -5, 1))):
    w = V(0, 2, y0, y1, 8, (34, 4+k*61, W-44, 59))
    rows += w.pl([(0, 0), (2, 0)], 'ax') + w.pl([(1, y0), (1, y1)], 'ds') + w.pl([(s, ev(t3, C, s, k)) for s in T], 'nw') + w.dot((1, ev(t3, C, 1, k)), '', 3.5) + f'<text x="10" y="{38+k*61}">{nm}</text>'
j1, j2 = V(0, 3, -1, 2.4, 14, (0, 0, W/2, Hh-18)), V(0, 3, -1, 2.4, 14, (W/2, 0, W/2, Hh-18))
no = j1.pl([(0, 0), (1, 1)], 'nw')+j1.pl([(1+i/20, 2-(i/20)**2) for i in range(21)], 'nw')+j1.pl([(2+i/20, -.5+(i/20)**2) for i in range(21)], 'nw')+j1.pl([(1, 1), (1, 2)], 'bl')+j1.pl([(2, 1), (2, -.5)], 'bl')+f'<text x="{W/4}" y="{Hh-9}" text-anchor="middle">розрив S</text>'
no += j2.pl([(i/20, 1.6*(i/20)**2) for i in range(21)], 'nw')+j2.pl([(1+i/20, 1.6-1.6*(i/20)**2) for i in range(21)], 'nw')+j2.pl([(2, 0), (3, 1.6)], 'nw')+''.join(j2.dot(p, 'rb', 5) for p in ((1, 1.6), (2, 0)))+f'<text x="{W*3/4}" y="{Hh-9}" text-anchor="middle">розрив S′</text>'
F['spline'] = wrap([
 fig(v.pl(P, 'tr')+kn+v.tx(P[1], 'вузол')+v.dot(P[0], 'st', 5)+v.dot(P[-1], 'go', 5), 'Ламана від планера. Її вершини беруть за вузли сплайна.', 1),
 fig(v.pl(P, 'ds')+''.join(v.pl(q, 'nw' if i % 2 == 0 else 'nw alt') for i, q in enumerate(cs))+kn+''.join(v.tx(q[12], f'S{i+1}', *o) for i, (q, o) in enumerate(zip(cs, ((-12, -4), (14, -4), (-12, -4), (4, -9)))))+v.dot(P[0], 'st', 5)+v.dot(P[-1], 'go', 5), 'На кожному відрізку свій кубічний поліном. У вузлах вони плавно переходять один в одного.', 2),
 fig(rows, 'Сплайн через (0;0), (1;2), (2;1) і його похідні. У вузлі x = 1 усі три лінії не мають розриву, на краях S″ = 0.', 3),
 fig(no, 'Це не сплайни: ліворуч у вузлах стрибає сама функція, праворуч — її похідна (злам).', 4)])

# ---------- оптимальне згладжування ----------
B = (0, 8, 0, 5.2); O = [(1.9, 2.0, 3.3, 3.9), (4.9, .7, 6.2, 2.6)]
K0 = [(.4, .5), (1.8, 3.0), (3.6, 1.3), (5.4, 1.9), (7.6, 4.7)]
def pen(q):
    P1 = sum(max(0, B[0]-x, x-B[1])+max(0, B[2]-y, y-B[3]) for x, y in q)
    P2 = sum(max(0, min(x-a+.15, c+.15-x, y-b+.15, d+.15-y)) for x, y in q for a, b, c, d in O); return P1, P2
flat = lambda K: [p for s in curve(K, 14) for p in s]
def obj(K): q = flat(K); a, b = pen(q); return L(q)+1e3*a+1e3*b
K, best, h = K0[:], obj(K0), .4
while h > 1e-3:
    imp = False
    for i in (1, 2, 3):
        for k in range(16):
            c = K[:]; c[i] = (K[i][0]+h*math.cos(k*math.pi/8), K[i][1]+h*math.sin(k*math.pi/8)); f = obj(c)
            if f < best-1e-9: K, best, imp = c, f, True
    if not imp: h /= 2
L0, L1 = L(flat(K0)), L(flat(K)); print('opt', round(L0, 2), pen(flat(K0)), '->', round(L1, 2), pen(flat(K)), [(round(x, 2), round(y, 2)) for x, y in K])
assert pen(flat(K0))[1] > 0 and pen(flat(K))[1] < 1e-9 and L1 < L0
v = V(0, 8, 0, 5.2, 10); ob = ''.join(v.rect(*o) for o in O); one = lambda K: [p for s in curve(K) for p in s]
ends = v.dot(K0[0], 'st', 5)+v.dot(K0[-1], 'go', 5)
def arrow(a, b):
    (x, y), (X, Y) = v.xy(a), v.xy(b); g = math.atan2(Y-y, X-x); s = f'<path class="bad" style="stroke-width:1.8" d="M{x:.1f} {y:.1f}L{X:.1f} {Y:.1f}'
    return s+''.join(f'M{X:.1f} {Y:.1f}L{X-7*math.cos(g+z):.1f} {Y-7*math.sin(g+z):.1f}' for z in (.45, -.45))+'"/>'
w = V(-1, 3, 0, 3, 24)
pl = w.rect(1, 0, 3, 3)+w.pl([(-1, 0), (3, 0)], 'ax')+w.pl([(-1, .02), (1, .02), (2.5, 2.8)], 'nw')+w.tx((0, 0), 'вільно: P = 0', 0, -10)+w.tx((2, 0), 'у перешкоді', 0, 16)+w.tx((1.6, 1.9), 'P росте', -14, 0, 'end')
bx = lambda x, y, ww, s, s2='', c='bx': f'<rect class="{c}" x="{x}" y="{y}" width="{ww}" height="40" rx="6"/><text x="{x+ww/2}" y="{y+(18 if s2 else 24)}" text-anchor="middle">{s}</text>'+(f'<text x="{x+ww/2}" y="{y+32}" text-anchor="middle" class="sm">{s2}</text>' if s2 else '')
ar = lambda d, hx, hy, g: f'<path class="tr" d="{d}"/><path class="tr" d="M{hx-6 if g=="r" else hx+6 if g=="l" else hx-4} {hy-4 if g in "rl" else hy+6 if g=="u" else hy-6}L{hx} {hy}L{hx-6 if g=="r" else hx+6 if g=="l" else hx+4} {hy+4 if g in "rl" else hy+6 if g=="u" else hy-6}"/>'
loop = bx(14, 20, 100, 'Сплайн', 'через вузли')+bx(156, 20, 100, 'f = L + P₁ + P₂', 'ціль')+bx(85, 126, 100, 'Оптимайзер', '', 'bx on')+ar('M114 40H154', 154, 40, 'r')+ar('M206 60V146H187', 187, 146, 'l')+ar('M85 146H64V62', 64, 62, 'u')+'<text x="212" y="108" class="sm">f</text><text x="58" y="108" text-anchor="end" class="sm">Δx, Δy</text>'
F['splineopt'] = wrap([
 fig(ob+v.pl(K0, 'ds')+v.pl(one(K0), 'nw red')+''.join(v.dot(p) for p in K0[1:-1])+ends, f'Звичайний сплайн гладкий, але заходить у перешкоди. Довжина {com(L0)}.', 1),
 fig(ob+v.pl(one(K), 'nw')+''.join(v.dot(p, 'rn')+arrow(p, q)+v.dot(q) for p, q in zip(K0[1:-1], K[1:-1]))+ends, f'Вузли зсунуто на Δx, Δy. Шлях вільний і коротший: {com(L1)}.', 2),
 fig(pl, 'Штрафна функція: нуль, доки обмеження виконано, і різке зростання після порушення.', 3),
 fig(loop, 'Цикл: оптимайзер зсуває вузли, отримує нове f і повторює, доки f зменшується.', 4)])

# ---------- Савицький–Голей ----------
def sgw(m, p):  # ваги центральної точки
    t = range(-m, m+1); A = [[sum(x**(i+j) for x in t) for j in range(p+1)] for i in range(p+1)]; a = solve(A, [1.]+[0.]*p); return [sum(a[i]*x**i for i in range(p+1)) for x in t]
assert all(abs(a*35-b) < 1e-9 for a, b in zip(sgw(2, 2), (-3, 12, 17, 12, -3)))
def fit(y, p=2): m = len(y)//2; t = range(-m, m+1); return solve([[sum(x**(i+j) for x in t) for j in range(p+1)] for i in range(p+1)], [float(sum(x**i*z for x, z in zip(t, y))) for i in range(p+1)])
def sg(y, m, p): w = sgw(m, p); return [y[i] if i < m or i >= len(y)-m else sum(a*b for a, b in zip(w, y[i-m:i+m+1])) for i in range(len(y))]
Y = [4, 2, 3, 7, 5, 6, 8, 6, 7]; S = sg(Y, 2, 2); raw = list(enumerate(Y)); v = V(-.3, 8.3, 0, 9.4, 12)
assert abs(S[3]-191/35) < 1e-9; print('sg', [round(s*35) for s in S], [round(s, 2) for s in S])
grid = v.pl([(-.3, 0), (8.3, 0)], 'ax'); rd = ''.join(v.dot(p) for p in raw)
win = lambda c: v.rect(c-2.35, 0, c+2.35, 9.4, 'win')
def poly(c): a = fit(Y[c-2:c+3]); return v.pl([(c+u/10, a[0]+a[1]*u/10+a[2]*(u/10)**2) for u in range(-21, 22)], 'nw')
num = ''.join(v.tx((i, Y[i]), str(Y[i]), 0, -8 if i != 2 else 17, 'middle', 'sm') for i in range(1, 6))
F['savgol'] = wrap([
 fig(win(3)+grid+v.pl(raw, 'tr')+rd+num+v.dot((3, 7), 'hi', 5)+v.tx((3, 0), 'вікно: 5 точок', 0, -7, 'middle', 'sm'), 'Вікно з п’яти точок. Згладжуємо центральну, її значення 7.', 1),
 fig(win(3)+grid+v.pl(raw, 'ds')+poly(3)+rd+v.pl([(3, 7), (3, S[3])], 'bl')+v.dot((3, S[3]), 'nwd', 5.5)+v.tx((3, S[3]), com(S[3]), -9, 3, 'end'), 'Парабола, найближча до всіх п’яти точок. Її значення в центрі, 5,46, стає новим положенням.', 2),
 fig(win(4)+grid+v.pl(raw, 'ds')+poly(4)+rd+v.dot((3, S[3]), 'nwd', 4.5)+v.pl([(4, Y[4]), (4, S[4])], 'bl')+v.dot((4, S[4]), 'nwd', 5.5)+v.tx((4, S[4]), com(S[4]), 2, -22, 'middle'), f'Вікно зсунуто на одну точку. Нова парабола, нове значення: {com(S[4])} замість {Y[4]}.', 3),
 fig(grid+v.pl(raw, 'ds')+''.join(v.dot(p, 'rn', 3) for p in raw)+v.pl(list(enumerate(S)), 'nw')+''.join(v.dot(p, 'nwd', 4) for p in enumerate(S)), 'Після проходу по всіх точках. Крайні точки лишено без змін, бо для них вікно неповне.', 4)])

random.seed(4); n = 41; tr = [(x/4, 1 if x/4 < 5 else 4) for x in range(n)]
base = [1+3/(1+math.exp(-(x/4-5)*3.2)) for x in range(n)]; y = [b+random.gauss(0, .22) for b in base]; xs = [x/4 for x in range(n)]
v = V(0, 10, 0, 5, 12); rw = v.pl(list(zip(xs, y)), 'tr')
rms = lambda a, b: math.sqrt(sum((p-q)**2 for p, q in zip(a, b))/len(a))
E = {(m, p): sg(y, m, p) for m, p in ((2, 2), (8, 2), (8, 4))}; inn = slice(8, n-8)
rough = lambda q: sum(abs(q[i+1]-2*q[i]+q[i-1]) for i in range(9, n-9))
for k, e in E.items(): print(k, 'відхилення від форми', round(rms(e[inn], base[inn]), 3), 'шорсткість', round(rough(e), 2))
print('raw', round(rough(y), 2))
g = lambda k: rw+v.pl(list(zip(xs, E[k])), 'nw')
F['savgolwin'] = wrap([fig(g((2, 2)), 'Вікно 5, порядок 2. Форма збережена, але частина нерівностей лишилася.', 'Вузьке вікно'), fig(g((8, 2)), 'Вікно 17, порядок 2. Гладко, але поворот розтягнуто.', 'Широке вікно'), fig(g((8, 4)), 'Вікно 17, порядок 4. Поворот точніший, нерівностей більше, ніж за порядку 2.', 'Вищий порядок')])
here = os.path.dirname(os.path.abspath(__file__))
open(os.path.join(here, '../js/figs-smooth.js'), 'w', encoding='utf8').write('/* Згенеровано tools/smooth_figs.py. */\nObject.assign(window.FIGS = window.FIGS || {}, '+json.dumps(F, ensure_ascii=False, indent=0)+');\n')
T = {'spline': 'Кубічний сплайн', 'splineopt': 'Оптимальне згладжування', 'savgol': 'Савицький–Голей: вікно 5, порядок 2', 'savgolwin': 'Як впливають ширина вікна і порядок полінома'}
out = os.environ.get('SHEET')
if out: open(out, 'w', encoding='utf8').write('<!doctype html><html data-theme="light"><meta charset="utf-8"><style>'+open(os.path.join(here, '../css/style.css'), encoding='utf8').read()+'body{padding:26px;background:#fff;width:1240px}.rrt{grid-template-columns:repeat(4,1fr)}h2{font:700 22px "IBM Plex Sans",Arial;margin:18px 0 4px}</style><body>'+''.join(f'<h2>{T[k]}</h2>{F[k]}' for k in T))
