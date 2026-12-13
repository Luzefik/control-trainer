"""Equation 3.0 (MTEF v3) → LaTeX для KaTeX.
Читає OLE-контейнер oleObjectN.bin (Compound File Binary), бере потік «Equation Native»,
розбирає записи MTEF v3 і будує рядок LaTeX. Без сторонніх бібліотек.
Використання: from mtef2tex import ole_to_tex; tex, unknown = ole_to_tex(bytes_of_bin)"""
import struct, re

# ---------------- CFB (OLE2) ----------------
def cfb_stream(data, name):
    if data[:8] != bytes.fromhex('d0cf11e0a1b11ae1'):
        raise ValueError('not CFB')
    ss = 1 << struct.unpack_from('<H', data, 30)[0]
    mss = 1 << struct.unpack_from('<H', data, 32)[0]
    n_fat = struct.unpack_from('<I', data, 44)[0]
    dir_start = struct.unpack_from('<I', data, 48)[0]
    cutoff = struct.unpack_from('<I', data, 56)[0]
    mfat_start = struct.unpack_from('<I', data, 60)[0]
    difat_start, n_difat = struct.unpack_from('<II', data, 68)
    sect = lambda i: data[512 + i * ss: 512 + (i + 1) * ss]
    difat = list(struct.unpack_from('<109I', data, 76))
    s = difat_start
    for _ in range(n_difat):
        blk = struct.unpack('<%dI' % (ss // 4), sect(s))
        difat += blk[:-1]; s = blk[-1]
    fat = []
    for i in difat[:n_fat]:
        fat += struct.unpack('<%dI' % (ss // 4), sect(i))
    def chain(s):
        out = []
        while s < 0xFFFFFFFA and len(out) < 100000:
            out.append(s); s = fat[s]
        return out
    dirdata = b''.join(sect(i) for i in chain(dir_start))
    entries = []
    for o in range(0, len(dirdata), 128):
        e = dirdata[o:o + 128]
        nl = struct.unpack_from('<H', e, 64)[0]
        entries.append((e[:max(0, nl - 2)].decode('utf-16-le', 'ignore'), e[66], *struct.unpack_from('<II', e, 116)))
    root = entries[0]
    for nm, typ, start, size in entries:
        if nm == name and typ == 2:
            if size < cutoff:
                mfat = []
                for i in chain(mfat_start):
                    mfat += struct.unpack('<%dI' % (ss // 4), sect(i))
                ministream = b''.join(sect(i) for i in chain(root[2]))
                out, s = b'', start
                while s < 0xFFFFFFFA and len(out) < size:
                    out += ministream[s * mss:(s + 1) * mss]; s = mfat[s]
                return out[:size]
            return b''.join(sect(i) for i in chain(start))[:size]
    raise KeyError(name)

# ---------------- символи ----------------
UNI = {  # Unicode → LaTeX
    'α': r'\alpha', 'β': r'\beta', 'γ': r'\gamma', 'δ': r'\delta', 'ε': r'\varepsilon', 'ϵ': r'\epsilon', 'ζ': r'\zeta',
    'η': r'\eta', 'θ': r'\theta', 'ϑ': r'\vartheta', 'ι': r'\iota', 'κ': r'\kappa', 'λ': r'\lambda', 'μ': r'\mu', 'ν': r'\nu',
    'ξ': r'\xi', 'ο': 'o', 'π': r'\pi', 'ϖ': r'\varpi', 'ρ': r'\rho', 'ϱ': r'\varrho', 'σ': r'\sigma', 'ς': r'\varsigma',
    'τ': r'\tau', 'υ': r'\upsilon', 'φ': r'\varphi', 'ϕ': r'\phi', 'χ': r'\chi', 'ψ': r'\psi', 'ω': r'\omega',
    'Γ': r'\Gamma', 'Δ': r'\Delta', 'Θ': r'\Theta', 'Λ': r'\Lambda', 'Ξ': r'\Xi', 'Π': r'\Pi', 'Σ': r'\Sigma',
    'Υ': r'\Upsilon', 'Φ': r'\Phi', 'Ψ': r'\Psi', 'Ω': r'\Omega',
    '−': '-', '–': '-', '—': '-', '≤': r'\le', '≥': r'\ge', '≠': r'\ne', '≈': r'\approx', '∞': r'\infty', '⋅': r'\cdot',
    '·': r'\cdot', '•': r'\bullet', '×': r'\times', '÷': r'\div', '→': r'\to', '←': r'\leftarrow', '↔': r'\leftrightarrow',
    '⇒': r'\Rightarrow', '⇐': r'\Leftarrow', '⇔': r'\Leftrightarrow', '↑': r'\uparrow', '↓': r'\downarrow', '∈': r'\in',
    '∉': r'\notin', '∋': r'\ni', '∂': r'\partial', '∇': r'\nabla', '∑': r'\sum', '∫': r'\int', '∏': r'\prod', '±': r'\pm',
    '∓': r'\mp', '…': r'\ldots', '⋯': r'\cdots', '⋮': r'\vdots', '⋱': r'\ddots', '°': r'^\circ', '≡': r'\equiv',
    '∀': r'\forall', '∃': r'\exists', '∧': r'\wedge', '∨': r'\vee', '¬': r'\neg', '∩': r'\cap', '∪': r'\cup',
    '⊂': r'\subset', '⊃': r'\supset', '⊆': r'\subseteq', '⊇': r'\supseteq', '∅': r'\varnothing', '′': "'", '″': "''",
    '∠': r'\angle', '⊥': r'\perp', '∥': r'\parallel', '∼': r'\sim', '≅': r'\cong', '∝': r'\propto', 'ℝ': r'\mathbb{R}',
    'ℜ': r'\mathbb{R}', '⟨': r'\langle', '⟩': r'\rangle', '〈': r'\langle', '〉': r'\rangle', '⌊': r'\lfloor', '⌋': r'\rfloor',
    '⌈': r'\lceil', '⌉': r'\rceil', '∘': r'\circ', '○': r'\circ', '⊗': r'\otimes', '⊕': r'\oplus', '≪': r'\ll', '≫': r'\gg',
    '{': r'\{', '}': r'\}', '%': r'\%', '#': r'\#', '&': r'\&', '_': r'\_', '~': r'\sim', '\\': r'\backslash', '|': '|',
    'ℓ': r'\ell', 'ℏ': r'\hbar', '∙': r'\cdot', '⁄': '/', '\u00a0': r'\ ', '\u2009': r'\,', '\u2002': r'\ ', '\u2003': r'\quad',
    '\ueb01': r'\,', '\ueb02': r'\,', '\ueb03': r'\;', '\ueb04': r'\quad', '\ueb05': r'\qquad', '\ueb08': '',
    '\uec07': '|', '\uec08': '|', '\uec09': r'\|', '\uec0a': r'\|', 'Ζ': 'Z', '︸': '', '︷': '', '\u200a': '', '\u200b': '', '\u2061': '', '\u2062': '', '\u2063': '', '\uf020': ' ', '‖': r'\|', '⊙': r'\odot',
}
# Старі коди шрифту Symbol (якщо символ збережено не в Unicode)
SYMG = dict(zip("abgdezhqiklmnxoprstucywGDQLXPSUFYW", "αβγδεζηθικλμνξοπρστυχψωΓΔΘΛΞΠΣΥΦΨΩ"))
SYMG.update({'f': 'φ', 'j': 'ϕ', 'J': 'ϑ', 'v': 'ϖ', 'V': 'ς'})
SYMC = {0xB6: '∂', 0xA3: '≤', 0xB3: '≥', 0xB9: '≠', 0xBB: '≈', 0xA5: '∞', 0xD7: '⋅', 0xB4: '×', 0xAE: '→', 0xAC: '←',
        0xC5: '⊕', 0xC6: '∅', 0xCE: '∈', 0xCF: '∉', 0xD1: '∇', 0xE5: '∑', 0xF2: '∫', 0xA2: '′', 0xB1: '±', 0xBC: '…',
        0xDE: '⇒', 0xDB: '⇔', 0xB0: '°', 0xBA: '≡', 0xC4: '⊗', 0xAF: '↓', 0xAD: '↑', 0xC2: 'ℝ', 0xD9: '∧', 0xDA: '∨',
        0xC7: '∩', 0xC8: '∪', 0xCC: '⊂', 0xC9: '⊃', 0xD0: '∠', 0xDC: '⇐', 0xD8: '¬', 0xB5: '∝', 0xE1: '⟨', 0xF1: '⟩',
        0xB7: '•', 0xB8: '÷', 0x22: '∀', 0x24: '∃', 0x27: '∋', 0x40: '≅', 0x5E: '⊥', 0x7E: '∼', 0x2D: '−', 0xD5: '∏'}
MTX = {0x26: '', 0x4C: r'\ldots', 0x4D: r'\cdots', 0x4E: r'\ddots', 0x4B: r'\vdots', 0x4F: r'\ddots', 0x6C: r'\ell',
       0x68: r'\hbar', 0x6D: r'\mp', 0x20: ''}
LOOK = dict(zip('АВЕКМНОРСТХаеорсухіІ', 'ABEKMHOPCTXaeopcyxiI'))   # кирилиця, схожа на латиницю
FUNC = {'sin', 'cos', 'tan', 'tg', 'ctg', 'cot', 'arctan', 'arcsin', 'arccos', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'lg',
        'exp', 'max', 'min', 'lim', 'det', 'sup', 'inf', 'arg', 'dim', 'ker', 'deg', 'sec', 'csc', 'th', 'sh', 'ch'}
# Вбудовані прикраси (EMBELL)
EMB = {2: r'\dot', 3: r'\ddot', 4: r'\overset{\cdot\cdot\cdot}', 5: "'", 6: "''", 7: "'", 8: r'\tilde', 9: r'\hat', 10: r'\not',
       11: r'\vec', 12: r'\overleftarrow', 13: r'\overleftrightarrow', 14: r'\vec', 15: r'\overleftarrow', 16: r'\bar',
       17: r'\bar', 18: "'''"}
FENCE = {'(': '(', ')': ')', '[': '[', ']': ']', '{': r'\{', '}': r'\}', '|': '|', '‖': r'\|', '⟨': r'\langle',
         '⟩': r'\rangle', '〈': r'\langle', '〉': r'\rangle', '<': r'\langle', '>': r'\rangle', '⌊': r'\lfloor', '⌋': r'\rfloor',
         '⌈': r'\lceil', '⌉': r'\rceil', '\uec07': '|', '\uec08': '|', '\uec09': r'\|', '\uec0a': r'\|'}
TF_TEXT, TF_FUNC, TF_VAR, TF_LCG, TF_UCG, TF_SYM, TF_VEC, TF_NUM, TF_U1, TF_U2, TF_MTX = range(1, 12)


def uchar(tf, ch):
    """Код символу → Unicode-рядок (з урахуванням старих кодів Symbol)."""
    if tf in (TF_LCG, TF_UCG, TF_SYM) and ch < 0x100:
        c = chr(ch)
        if tf in (TF_LCG, TF_UCG) and c in SYMG: return SYMG[c]
        if ch in SYMC: return SYMC[ch]
        if tf == TF_SYM and c in SYMG and ch >= 0x41: return SYMG[c]
        return c
    if 0x80 <= ch < 0x100 and tf in (TF_TEXT, TF_VAR, TF_FUNC):
        try: return bytes([ch]).decode('cp1251')
        except Exception: return chr(ch)
    return chr(ch)


# ---------------- розбір MTEF v3 ----------------
class P:
    def __init__(self, b):
        self.b, self.i = b, 0

    def u8(self):
        v = self.b[self.i]; self.i += 1; return v

    def u16(self):
        v = struct.unpack_from('<H', self.b, self.i)[0]; self.i += 2; return v

    def nudge(self):
        dx, dy = self.u8(), self.u8()
        if dx == 128 or dy == 128: self.i += 4

    def objlist(self):
        out = []
        while self.i < len(self.b):
            tag = self.u8()
            rt, opt = tag & 0x0F, tag >> 4
            if rt == 0: break
            o = self.record(rt, opt)
            if o is not None: out.append(o)
        return out

    def record(self, rt, opt):
        if rt in (1, 2, 3, 4, 5, 6) and opt & 0x8: self.nudge()
        if rt == 1:                                    # LINE
            if opt & 0x4: self.u8()
            if opt & 0x2: self.ruler()
            if opt & 0x1: return ('line', [])
            return ('line', self.objlist())
        if rt == 2:                                    # CHAR
            tf = self.u8() - 128
            ch = self.u16()
            emb = []
            if opt & 0x2:
                emb = [e[1] for e in self.objlist() if e[0] == 'emb']
            return ('char', tf, ch, emb)
        if rt == 3:                                    # TMPL
            sel, var, _o = self.u8(), self.u8(), self.u8()
            return ('tmpl', sel, var, self.objlist())
        if rt == 4:                                    # PILE
            hal, val = self.u8(), self.u8()
            if opt & 0x2: self.ruler()
            return ('pile', hal, self.objlist())
        if rt == 5:                                    # MATRIX
            val, hj, vj, rows, cols = self.u8(), self.u8(), self.u8(), self.u8(), self.u8()
            self.i += ((rows + 1) * 2 + 7) // 8 + ((cols + 1) * 2 + 7) // 8
            return ('matrix', rows, cols, hj, self.objlist())
        if rt == 6:                                    # EMBELL (тип — 2 байти у v3)
            return ('emb', self.u16())
        if rt == 7: self.ruler_body(); return None
        if rt == 8:                                    # FONT
            self.u8(); self.u8()
            while self.u8() != 0: pass
            return None
        if rt == 9:                                    # SIZE
            b = self.u8()
            if b == 101: self.u16()
            elif b == 100: self.u8(); self.u16()
            else: self.u8()
            return None
        if 10 <= rt <= 14: return None                 # FULL, SUB, SUB2, SYM, SUBSYM
        raise ValueError('record %d at %d' % (rt, self.i))

    def ruler(self):
        self.u8(); self.ruler_body()

    def ruler_body(self):
        n = self.u8(); self.i += 3 * n


# ---------------- дерево → LaTeX ----------------
def cat(parts):
    """З'єднати шматки, не склеюючи керівне слово з наступною літерою (\\backslash O, не \\backslashO)."""
    out = ''
    for p in parts:
        if p and out and re.search(r'\\[A-Za-z]+$', out) and p[0].isalpha(): out += ' '
        out += p
    return out

class T:
    def __init__(self):
        self.unknown = set()

    def tex1(self, tf, c):
        if tf == TF_MTX and ord(c) < 0x100:
            if ord(c) in MTX: return MTX[ord(c)]
            self.unknown.add(('mtx', hex(ord(c)))); return ''
        if c in UNI: return UNI[c]
        if c in LOOK: return LOOK[c]
        if re.match('[А-Яа-яЇїІіЄєҐґ]', c): return r'\text{' + c + '}'
        if ord(c) < 0x80 or c.isalpha(): return c
        self.unknown.add(('u', hex(ord(c)))); return '⟦%X⟧' % ord(c)

    def word(self, s, tf):
        """Слово з текстового/функціонального шрифту."""
        s = ''.join(LOOK.get(c, c) for c in s)
        if re.search('[А-Яа-яЇїІіЄєҐґ]', s):
            return r'\text{' + s.replace('\\', '').replace('{', '').replace('}', '') + '}'
        out = []
        for part in re.split(r'([A-Za-z]{2,})', s):
            if not part: continue
            if re.fullmatch(r'[A-Za-z]{2,}', part):
                out.append((' \\' + part + ' ') if part in FUNC else r'\operatorname{' + part + '}')
            else:
                out.append(cat(self.tex1(tf, c) if c not in ' ' else ' ' for c in part))
        return cat(out)

    def line(self, objs):
        out, i = [], 0
        while i < len(objs):
            o = objs[i]
            if o[0] == 'char':
                tf = o[1]
                if tf in (TF_FUNC, TF_TEXT) and not o[3]:
                    j, s = i, ''
                    while j < len(objs) and objs[j][0] == 'char' and objs[j][1] == tf and not objs[j][3]:
                        s += uchar(tf, objs[j][2]); j += 1
                    out.append(self.word(s, tf)); i = j; continue
                t = self.tex1(tf, uchar(tf, o[2]))
                if tf == TF_VEC and t.isalpha(): t = r'\mathbf{' + t + '}'
                if t == ',' and out and out[-1][-1:].isdigit() and i + 1 < len(objs) and objs[i + 1][0] == 'char' and chr(objs[i + 1][2]).isdigit():
                    t = '{,}'
                for e in o[3]:
                    a = EMB.get(e)
                    if a is None: self.unknown.add(('emb', e)); continue
                    t = t + a if a.startswith("'") else a + '{' + t + '}'
                if t.startswith('\\') and t[-1].isalpha(): t += ' '
                out.append(t)
            elif o[0] == 'line': out.append(self.line(o[1]))
            elif o[0] == 'tmpl':
                t = self.tmpl(o)
                if t[:1] in '_^' and out and re.search(r'(^|[^\\])[_^]\{[^{}]*\}$', out[-1]) and out[-1].lstrip('{}')[:1] == t[:1]:
                    t = '{}' + t          # другий індекс того ж виду: x_{2}{}_{max}
                out.append(t)
            elif o[0] == 'pile': out.append(self.pile(o))
            elif o[0] == 'matrix': out.append(self.matrix(o))
            i += 1
        return cat(out)

    def slot(self, o):
        if o is None: return ''
        if o[0] == 'line': return self.line(o[1])
        if o[0] == 'pile': return self.pile(o)
        return self.line([o])

    def pile(self, o):
        _, hal, lines = o
        rows = [self.slot(l) for l in lines]
        if len(rows) == 1: return rows[0]
        col = {1: 'l', 2: 'c', 3: 'r'}.get(hal, 'l')
        return r'\begin{array}{' + col + '}' + r' \\ '.join(rows) + r'\end{array}'

    def matrix(self, o):
        _, rows, cols, hj, cells = o
        cells = [self.slot(c) for c in cells]
        body = r' \\ '.join(' & '.join(cells[r * cols:(r + 1) * cols]) for r in range(rows))
        return r'\begin{matrix}' + body + r'\end{matrix}'

    def tmpl(self, o):
        _, sel, var, kids = o
        slots = [k for k in kids if k[0] in ('line', 'pile')]
        chars = [k for k in kids if k[0] == 'char']
        S = lambda n: self.slot(slots[n]) if n < len(slots) else ''
        # MTEF v3: 0 ⟨⟩, 1 (), 2 {}, 3 [], 4 ||, 5 ‖‖, 6 ⌊⌋, 7 ⌈⌉, 8–12 інтервали
        if sel <= 12:
            dflt = {0: (r'\langle', r'\rangle'), 1: ('(', ')'), 2: (r'\{', r'\}'), 3: ('[', ']'), 4: ('|', '|'),
                    5: (r'\|', r'\|'), 6: (r'\lfloor', r'\rfloor'), 7: (r'\lceil', r'\rceil'), 8: ('[', '['), 9: (']', ']'),
                    10: (']', '['), 11: ('[', ')'), 12: ('(', ']')}[sel]
            fl = [FENCE.get(uchar(c[1], c[2]), self.tex1(c[1], uchar(c[1], c[2]))) for c in chars]
            if sel <= 7:
                hasL, hasR = (var & 1) or not (var & 3), (var & 2) or not (var & 3)
                L = (fl[0] if fl else dflt[0]) if hasL else ''
                R = (fl[-1] if fl else dflt[1]) if hasR else ''
                if hasR and not hasL and fl: R = fl[0]
            else:
                L, R = (fl[0], fl[-1]) if len(fl) >= 2 else dflt
            inner = S(0)
            if L == r'\{' and not R and inner.startswith(r'\begin{array}'):
                return r'\begin{cases}' + re.sub(r'^\\begin\{array\}\{.\}|\\end\{array\}$', '', inner) + r'\end{cases}'
            if inner.startswith(r'\begin{matrix}') and inner.endswith(r'\end{matrix}') and inner.count(r'\begin{matrix}') == 1 and L and R:
                env = {'(': 'pmatrix', '[': 'bmatrix', '|': 'vmatrix', r'\{': 'Bmatrix', r'\|': 'Vmatrix'}.get(L)
                if env and (L, R) in (('(', ')'), ('[', ']'), ('|', '|'), (r'\{', r'\}'), (r'\|', r'\|')):
                    return inner.replace('{matrix}', '{' + env + '}')
            return r'\left' + (L or '.') + ' ' + inner + r' \right' + (R or '.')
        if sel == 13:                                   # корінь: [підкорене][показник]
            idx = S(1)
            return r'\sqrt[' + idx + ']{' + S(0) + '}' if idx else r'\sqrt{' + S(0) + '}'
        if sel == 14:                                   # дріб
            return r'\dfrac{' + S(0) + '}{' + S(1) + '}'
        if sel == 15:                                   # індекси: [нижній][верхній]
            sub, sup = S(0), S(1)
            return ('_{' + sub + '}' if sub else '') + ('^{' + sup + '}' if sup else '') or '{}'
        if sel in (16, 17):
            return (r'\underline{' if sel == 16 else r'\overline{') + S(0) + '}'
        if sel in (18, 19, 20):
            a = {18: r'\xleftarrow', 19: r'\xrightarrow', 20: r'\xleftrightarrow'}[sel]
            return a + ('[' + S(1) + ']' if S(1) else '') + '{' + S(0) + '}'
        if 21 <= sel <= 26:                             # інтеграли
            op = {21: r'\int', 22: r'\iint', 23: r'\iiint', 24: r'\oint', 25: r'\oint', 26: r'\oint'}[sel]
            if chars: op = {'∫': r'\int', '∬': r'\iint', '∭': r'\iiint', '∮': r'\oint'}.get(uchar(chars[0][1], chars[0][2]), op)
            lo, hi = S(1), S(2)
            return op + ('_{' + lo + '}' if lo else '') + ('^{' + hi + '}' if hi else '') + ' ' + S(0)
        if sel in (27, 28):                             # горизонтальні фігурні дужки
            return (r'\underbrace{' + S(0) + '}_{' + S(1) + '}') if sel == 28 else (r'\overbrace{' + S(0) + '}^{' + S(1) + '}')
        if 29 <= sel <= 38:                             # суми, добутки, об'єднання…
            op = {29: r'\sum', 30: r'\sum', 31: r'\prod', 32: r'\prod', 33: r'\coprod', 34: r'\coprod', 35: r'\bigcup',
                  36: r'\bigcup', 37: r'\bigcap', 38: r'\bigcap'}[sel]
            if chars: op = {'∑': r'\sum', '∏': r'\prod', '∐': r'\coprod', '∪': r'\bigcup', '∩': r'\bigcap'}.get(uchar(chars[0][1], chars[0][2]), op)
            lo, hi = S(1), S(2)
            return op + ('_{' + lo + '}' if lo else '') + ('^{' + hi + '}' if hi else '') + ' ' + S(0)
        if sel == 39:                                   # lim / max / min з нижнім індексом
            return S(0) + (('_{' + S(1) + '}') if S(1) else '') + (('^{' + S(2) + '}') if S(2) else '')
        if sel == 40: return S(0) + r'\,\big)\,' + S(1)
        if sel == 41: return S(0) + '/' + S(1)
        if sel in (42, 43):
            return S(0) + ('_{' + S(1) + '}' if S(1) else '') + ('^{' + S(2) + '}' if S(2) else '')
        if sel == 44: return '{}' + ('_{' + S(0) + '}' if S(0) else '') + ('^{' + S(1) + '}' if S(1) else '')
        if sel == 45: return r'\langle ' + S(0) + r'\mid ' + S(1) + r'\rangle'
        if sel in (46, 47):
            return (r'\overbrace{' if sel == 47 else r'\underbrace{') + S(0) + '}'
        self.unknown.add(('tmpl', sel))
        return ' '.join(self.slot(s) for s in slots)


def mtef_to_tex(m):
    if m[0] != 3:
        raise ValueError('MTEF version %d' % m[0])
    p = P(m[5:])
    tree = p.objlist()
    t = T()
    tex = ''.join(t.slot(o) if o[0] in ('line', 'pile') else t.line([o]) for o in tree)
    tex = re.sub(r'\\text\{\s*\}', ' ', tex)
    tex = re.sub(r'(\d),(?=\d)', r'\1{,}', tex)      # десяткова кома: 0,5 → 0{,}5
    # назви функцій, набрані як змінні (курсивом): arctg, sign, sin…
    tex = re.sub(r'(?<![\\A-Za-z{])(arcctg|arctg|ctg|tg|sign|sat|argmin|argmax)(?![A-Za-z])', r'\\operatorname{\1}', tex)
    tex = re.sub(r'(?<![\\A-Za-z{])(arcsin|arccos|sin|cos|exp|ln|max|min|det)(?![A-Za-z])', r'\\\1 ', tex)
    tex = re.sub(r'\s+', ' ', tex).strip()
    return tex, t.unknown


def ole_to_tex(data):
    eq = cfb_stream(data, 'Equation Native')
    hdr = struct.unpack_from('<H', eq, 0)[0]
    return mtef_to_tex(eq[hdr:])
