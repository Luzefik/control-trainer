"""Minimal WMF renderer for Microsoft Equation 3.0 previews (text, lines, polygons) -> PNG via Pillow."""
import struct, sys
from PIL import Image, ImageDraw, ImageFont

SYMBOL = {c: u for c, u in zip(
    "abgdezhqiklmnxoprstufcywjvGDQLXPSUFYWJVe",  # j = ϕ, J = ϑ (як у шрифті Symbol)
    "αβγδεζηθικλμνξοπρστυφχψωϕϖΓΔΘΛΞΠΣΥΦΨΩϑςε")}
SYMBOL.update({'\xb6': '∂', '\xa3': '≤', '\xb3': '≥', '\xb9': '≠', '\xbb': '≈', '\xa5': '∞', '\xd7': '·', '\xb4': '×',
               '\xae': '→', '\xac': '←', '\xc5': '⊕', '\xc6': '∅', '\xce': '∈', '\xd1': '∇', '\xe5': '∑', '\xf2': '∫',
               '\xf3': '⌠', '\xf5': '⌡', '\xe6': '⎛', '\xe7': '⎜', '\xe8': '⎝', '\xf6': '⎞', '\xf7': '⎟', '\xf8': '⎠',
               '\xe9': '⎡', '\xea': '⎢', '\xeb': '⎣', '\xf9': '⎤', '\xfa': '⎥', '\xfb': '⎦', '\xec': '⎧', '\xed': '⎨',
               '\xee': '⎩', '\xfc': '⎫', '\xfd': '⎬', '\xfe': '⎭', '\xef': '⎪', '-': '−', '\xa2': '′', '\xa4': '/',
               '\xb1': '±', '\xbc': '…', '\xd6': '√', '\xa7': '♣', '\xde': '⇒', '\xdb': '⇔', '\xb0': '°', '\xc0': 'ℵ',
               '\xe1': '⟨', '\xf1': '⟩', '\xbe': '—', '\xb5': '∝', '\xba': '≡', '\xc4': '⊗', '\xbd': '|', '\xaf': '↓', '\xad': '↑',
               '\xc2': 'ℝ', '\xd9': '∧', '\xda': '∨', '\xc7': '∩', '\xc8': '∪', '\xcc': '⊂', '\xc9': '⊃', '\xcf': '∉',
               '\xd0': '∠', '\xdc': '⇐', '\xc3': '℘', '\xd8': '¬'})
SYMBOL.update({'"': '∀', '$': '∃', "'": '∋', '@': '≅', '^': '⊥', '~': '∼', '\xd5': '∏', '\xb7': '•', '\xb8': '÷', '\xd3': '©',
               'A': 'Α', 'B': 'Β', 'C': 'Χ', 'E': 'Ε', 'H': 'Η', 'I': 'Ι', 'K': 'Κ', 'M': 'Μ', 'N': 'Ν', 'O': 'Ο', 'R': 'Ρ', 'T': 'Τ', 'Z': 'Ζ', 'V': 'ς'})
MT_EXTRA = {'&': '\u02d9', 'o': '∘', 'U': '⋃', 'I': '⋂', 'K': '…', 'L': '⋯', 'M': '⋮', 'O': '⋱', 'l': 'ℓ', 'h': 'ℏ', 'm': '∓', '\x9a': ''}
FONTS = {
    (False, False): '/System/Library/Fonts/Supplemental/Times New Roman.ttf',
    (True, False): '/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf',
    (False, True): '/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf',
    (True, True): '/System/Library/Fonts/Supplemental/Times New Roman Bold Italic.ttf',
}
SYMF = '/System/Library/Fonts/Supplemental/STIXTwoMath.otf'
import os
SYM_MAC = '/System/Library/Fonts/Symbol.ttf'  # ті самі метрики, що у Windows Symbol
if not os.path.exists(SYMF):
    SYMF = '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'


def render(path, out, scale=3.0):
    d = open(path, 'rb').read()
    off = 0
    left = top = 0
    if struct.unpack_from('<I', d, 0)[0] == 0x9AC6CDD7:
        _, _, left, top, right, bottom, inch = struct.unpack_from('<IhhhhhH', d, 0)
        off = 22
    hsize = struct.unpack_from('<H', d, off + 2)[0] * 2
    off += hsize
    recs = []
    while off + 6 <= len(d):
        size, fn = struct.unpack_from('<IH', d, off)
        if size < 3:
            break
        recs.append((fn, d[off + 6: off + size * 2]))
        off += size * 2
        if fn == 0:
            break
    org = [0, 0]; ext = [1, 1]
    for fn, p in recs:
        if fn == 0x020B: org = [struct.unpack_from('<h', p, 2)[0], struct.unpack_from('<h', p, 0)[0]]
        if fn == 0x020C: ext = [struct.unpack_from('<h', p, 2)[0], struct.unpack_from('<h', p, 0)[0]]
    W, H = abs(ext[0]), abs(ext[1])
    # target: ~ 1 logical unit -> k pixels, choose so that typical font (~ 1/6 inch) ~ 36 px
    k = scale * 96 / 1440 if W > 400 else scale  # twips-like units
    if W * k > 4000: k = 4000 / W
    img = Image.new('RGB', (max(1, int(W * k) + 4), max(1, int(H * k) + 4)), 'white')
    dr = ImageDraw.Draw(img)
    X = lambda x: (x - org[0]) * k * (1 if ext[0] > 0 else -1) + 2
    Y = lambda y: (y - org[1]) * k * (1 if ext[1] > 0 else -1) + 2
    objs = {}
    def add(o):
        i = 0
        while i in objs: i += 1
        objs[i] = o
    font = None; align = 0; cur = (0, 0); pen_w = 1; fill = None
    for fn, p in recs:
        if fn == 0x02FB:
            h, w, esc, ori, wt = struct.unpack_from('<hhhhh', p, 0)
            it, ul, so, cs = p[10], p[11], p[12], p[13]
            face = p[18:50].split(b'\0')[0].decode('latin1')
            add(('font', abs(h), it, wt >= 600, cs, face, abs(w)))
        elif fn in (0x02FA, 0x02FC, 0x06FF, 0x01F9, 0x0142, 0x00F7):
            if fn == 0x02FA:
                style, wx = struct.unpack_from('<Hh', p, 0)
                add(('pen', style, wx))
            elif fn == 0x02FC:
                style = struct.unpack_from('<H', p, 0)[0]
                add(('brush', style))
            else:
                add(('other',))
        elif fn == 0x012D:
            i = struct.unpack_from('<H', p, 0)[0]
            o = objs.get(i)
            if o and o[0] == 'font': font = o
            if o and o[0] == 'pen': pen_w = max(1, int(o[2] * k)) if o[1] != 5 else 0
            if o and o[0] == 'brush': fill = (o[1] != 1)
        elif fn == 0x01F0:
            objs.pop(struct.unpack_from('<H', p, 0)[0], None)
        elif fn == 0x012E:
            align = struct.unpack_from('<H', p, 0)[0]
        elif fn == 0x0214:
            y, x = struct.unpack_from('<hh', p, 0); cur = (x, y)
        elif fn == 0x0213:
            y, x = struct.unpack_from('<hh', p, 0)
            if pen_w: dr.line([X(cur[0]), Y(cur[1]), X(x), Y(y)], fill='black', width=pen_w)
            cur = (x, y)
        elif fn in (0x0324, 0x0325):
            n = struct.unpack_from('<h', p, 0)[0]
            pts = [(X(struct.unpack_from('<h', p, 2 + 4 * i)[0]), Y(struct.unpack_from('<h', p, 4 + 4 * i)[0])) for i in range(n)]
            if fn == 0x0324:
                dr.polygon(pts, fill='black' if fill is not False else None, outline='black')
            else:
                dr.line(pts, fill='black', width=max(1, pen_w))
        elif fn == 0x041B:
            b, r, t, l = struct.unpack_from('<hhhh', p, 0)
            dr.rectangle([X(l), Y(t), X(r), Y(b)], fill='black' if fill else None, outline='black')
        elif fn in (0x0521, 0x0A32):
            if fn == 0x0521:
                n = struct.unpack_from('<h', p, 0)[0]
                s = p[2:2 + n]
                o2 = 2 + n + (n & 1)
                y, x = struct.unpack_from('<hh', p, o2)
            else:
                y, x, n, opt = struct.unpack_from('<hhhH', p, 0)
                o2 = 8 + (8 if opt & 6 else 0)
                s = p[o2:o2 + n]
            if not font: continue
            _, fh, it, bold, cs, face, fw = font
            txt = s.decode({204: 'cp1251', 161: 'cp1253'}.get(cs, 'latin1' if cs == 2 else 'cp1252'), 'replace')
            sym = cs == 2 or 'Symbol' in face or 'MT Extra' in face
            if sym:
                txt = ''.join((MT_EXTRA if 'MT Extra' in face else SYMBOL).get(c, c) for c in txt)
            px = max(6, int(fh * k))
            if 'MT Extra' in face and txt and set(txt) <= set('1234'):  # шматки горизонтальної фігурної дужки
                t = max(2, px // 18); u = px * 0.46; y0 = Y(y) - px * 0.28; r = px * 0.16
                for j, c in enumerate(txt):
                    a0 = X(x) + j * u; a1 = a0 + u * 1.7; m = (a0 + a1) / 2
                    if c in '4': dr.line([a0, y0, a1, y0], fill='black', width=t)
                    if c == '1': dr.line([a0 + t, y0 - r, a0 + r, y0, a1, y0], fill='black', width=t, joint='curve')
                    if c == '3': dr.line([a0, y0, a1 - r, y0, a1 - t, y0 - r], fill='black', width=t, joint='curve')
                    if c == '2': dr.line([a0, y0, m - r / 2, y0, m, y0 + r, m + r / 2, y0, a1, y0], fill='black', width=t, joint='curve')
                continue
            try:
                mac = 'Symbol' in face and os.path.exists(SYM_MAC) and 'ℝ' not in txt
                if mac: txt = txt.translate({0xb7: 0x22c5, 0x27e8: 0x2329, 0x27e9: 0x232a, 0x2014: 0x23af})
                f = ImageFont.truetype(SYM_MAC if mac else SYMF if sym else FONTS[(bool(it), bool(bold))], px)
            except Exception:
                f = ImageFont.load_default()
            anchor = 'ls' if (align & 24) == 24 else 'la'
            dy = int(px * 0.12) if txt == '\u02d9' else 0  # крапку похідної трохи вище, щоб не ховалась у високих літерах (ϑ)
            if sym and fw:  # розтягнуті дужки: висота й ширина задані окремо
                b = f.getbbox(txt, anchor=anchor); g = Image.new('L', (max(1, b[2] - b[0]), max(1, b[3] - b[1])), 0)
                ImageDraw.Draw(g).text((-b[0], -b[1]), txt, font=f, fill=255, anchor=anchor)
                sx = fw / (0.6 * fh); g = g.resize((max(1, round(g.width * sx)), g.height), Image.LANCZOS)
                img.paste('black', (round(X(x) + b[0] * sx), round(Y(y) + b[1])), g); continue
            dr.text((X(x), Y(y) - dy), txt, font=f, fill='black', anchor=anchor)
    img.save(out)


if __name__ == '__main__':
    render(sys.argv[1], sys.argv[2])
