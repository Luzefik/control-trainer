"""Збирає js/data-lectures.js з файлів .pptx: текст кожного слайда, формули (WMF→PNG) і зображення.
Запуск: python3 tools/build_lectures.py <тека з pptx>
Потрібен tools/wmf2png.py (власний рендерер формул Microsoft Equation 3.0)."""
import zipfile, re, sys, os, glob, json, io, html
sys.path.insert(0, os.path.dirname(__file__))
from wmf2png import render
from mtef2tex import ole_to_tex
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../lectures/pptx')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'lectures')
NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main'

def save_img(im, path, maxw):
    im = im.convert('RGBA')
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    if im.mode == 'RGBA':
        bg = Image.new('RGB', im.size, 'white'); bg.paste(im, mask=im.split()[3]); im = bg
    im = im.convert('RGB')
    if path.endswith('.png'):
        im.quantize(64).save(path, optimize=True)
    else:
        im.save(path, quality=80, optimize=True)

def rels_of(z, s):
    r = z.read(s.replace('slides/', 'slides/_rels/') + '.rels').decode('utf8')
    out = {}
    for m in re.finditer(r'<Relationship [^>]*>', r):
        t = m.group(0)
        i = re.search(r'Id="([^"]+)"', t).group(1)
        tg = re.search(r'Target="([^"]+)"', t).group(1)
        out[i] = tg
    return out

def para_text(x):
    paras = []
    for p in re.finditer(r'<a:p>(.*?)</a:p>|<a:p [^>]*>(.*?)</a:p>', x, re.S):
        body = p.group(1) or p.group(2) or ''
        t = ''.join(re.findall(r'<a:t>([^<]*)</a:t>', body))
        t = html.unescape(t).strip()
        if t: paras.append(t)
    return paras

lectures = []
for f in sorted(glob.glob(SRC + '/*.pptx'), key=lambda p: int(re.search(r'_(\d+)', os.path.basename(p)).group(1))):
    n = int(re.search(r'_(\d+)', os.path.basename(f)).group(1))
    z = zipfile.ZipFile(f)
    d = f'{OUT}/L{n:02d}'; os.makedirs(d, exist_ok=True)
    pres = z.read('ppt/presentation.xml').decode('utf8')
    prels = z.read('ppt/_rels/presentation.xml.rels').decode('utf8')
    pmap = {}
    for m in re.finditer(r'<Relationship [^>]*>', prels):
        t = m.group(0)
        pmap[re.search(r'Id="([^"]+)"', t).group(1)] = re.search(r'Target="([^"]+)"', t).group(1)
    order = [pmap[r] for r in re.findall(r'<p:sldId [^>]*r:id="([^"]+)"', pres)]
    slides = []
    for k, tgt in enumerate(order, 1):
        s = 'ppt/' + tgt.lstrip('/').replace('ppt/', '')
        x = z.read(s).decode('utf8')
        rm = rels_of(z, s)
        hidden = 'show="0"' in x[:300]
        # формули: LaTeX з об'єкта Equation 3.0 + PNG оригіналу (запасний варіант і звірка)
        eqs, visio = [], []
        for m in re.finditer(r'<p:oleObj.*?</p:oleObj>', x, re.S):
            ob = m.group(0)
            prev = [rm[i] for i in re.findall(r'r:embed="([^"]+)"', ob) if rm.get(i, '').lower().endswith(('.wmf', '.emf'))]
            if not prev: continue          # mc:Choice без прев'ю — та сама формула є в mc:Fallback
            rid = re.search(r'r:id="([^"]+)"', ob)
            if 'Equation' not in (re.search(r'progId="([^"]*)"', ob) or [None, ''])[1]:
                visio.append(prev[0]); continue
            img = f's{k:02d}_e{len(eqs)}.png'
            try:
                tmp = f'{d}/_t.wmf'; open(tmp, 'wb').write(z.read('ppt/' + prev[0].replace('../', '')))
                tp = f'{d}/_e.png'; render(tmp, tp)
                save_img(Image.open(tp), f'{d}/{img}', 1100)
            except Exception as ex:
                print('formula img fail', n, k, ex); img = None
            tex = None
            try:
                tex, unk = ole_to_tex(z.read('ppt/' + rm[rid.group(1)].replace('../', '')))
                if unk or '⟦' in tex or not tex: print('formula tex partial', n, k, unk); tex = None
            except Exception as ex:
                print('formula tex fail', n, k, ex)
            if tex or img: eqs.append({'t': tex, 'i': img})
        # картинки (не формули)
        pics = []
        xp = re.sub(r'<p:oleObj.*?</p:oleObj>', '', x, flags=re.S)
        targets = []
        for m in re.finditer(r'<p:pic>.*?</p:pic>', xp, re.S):
            e = re.search(r'r:embed="([^"]+)"', m.group(0))
            if e: targets.append(rm.get(e.group(1), ''))
        for t in targets + visio:
            path = 'ppt/' + t.replace('../', '')
            ext = t.lower().rsplit('.', 1)[-1]
            try:
                data = z.read(path)
            except KeyError:
                continue
            name = f's{k:02d}_p{len(pics)}'
            try:
                if ext in ('wmf', 'emf'):
                    tmp = f'{d}/_t.wmf'; open(tmp, 'wb').write(data)
                    tp = f'{d}/_e.png'; render(tmp, tp); im = Image.open(tp)
                elif ext in ('png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff'):
                    im = Image.open(io.BytesIO(data))
                else:
                    continue
                if im.width < 40 or im.height < 40: continue
                photo = ext in ('jpg', 'jpeg')
                out = f'{name}.{"jpg" if photo else "png"}'
                save_img(im, f'{d}/{out}', 900)
                pics.append(out)
            except Exception as ex:
                print('pic fail', n, k, t, ex)
        paras = para_text(x)
        slides.append({'n': k, 'text': paras, 'eqs': eqs, 'pics': pics, 'neq': len(eqs)})
    for junk in ('_t.wmf', '_e.png'):
        if os.path.exists(f'{d}/{junk}'): os.remove(f'{d}/{junk}')
    # назва: найдовший рядок великими літерами на слайдах 1–3
    title = ''
    for s in slides[:3]:
        tx = s['text']
        for i, t in enumerate(tx):
            if t.startswith('Презентація до лекції') and i + 1 < len(tx):
                title = tx[i + 1]; break
        if title: break
    title = title.strip('«»"')
    title = title[0] + title[1:].lower() if title else ''
    title = re.sub(r'\. (\w)', lambda m: '. ' + m.group(1).upper(), title)
    for ab in ('Шнм', 'Під-', 'Lqr', 'Mpc'):
        title = title.replace(ab.lower(), ab.upper() if ab != 'Під-' else 'ПІД-').replace(ab, ab.upper() if ab != 'Під-' else 'ПІД-')
    plan = []
    for s in slides[:5]:
        if s['text'] and s['text'][0].startswith('План'):
            plan = [t for t in s['text'][1:] if not t.isdigit()]; break
    lectures.append({'n': n, 'title': title, 'plan': plan, 'file': os.path.basename(f), 'slides': slides})
    print(n, len(slides), 'slides', sum(s['neq'] for s in slides), 'formulas', sum(1 for s in slides for e in s['eqs'] if e['t']), 'tex', sum(len(s['pics']) for s in slides), 'pics', '|', title)

meta = [{'n': l['n'], 'title': l['title'], 'plan': l['plan'], 'file': l['file'], 'nslides': len(l['slides'])} for l in lectures]
with open(os.path.join(ROOT, 'js/lectures-meta.js'), 'w') as fo:
    fo.write('/* Згенеровано tools/build_lectures.py: лише назви й плани лекцій (публікується). */\nwindow.LECTURES_META = ')
    json.dump(meta, fo, ensure_ascii=False, separators=(',', ':'))
    fo.write(';\n')
# повні слайди — лише локально (матеріал викладача, у .gitignore)
with open(os.path.join(ROOT, 'js/data-lectures.js'), 'w') as fo:
    fo.write('/* Згенеровано tools/build_lectures.py — не редагуйте вручну. */\nwindow.LECTURES = ')
    json.dump(lectures, fo, ensure_ascii=False, separators=(',', ':'))
    fo.write(';\n')
