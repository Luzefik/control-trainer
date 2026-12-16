"""pptx -> PDF посторінково: WMF-формули -> прозорі PNG (крапки похідних малюємо самі), Quick Look по одному слайду, Chrome -> PDF.
Лише macOS; потрібні Chrome, poppler (pdftocairo), Pillow, numpy. Запуск з порожньої теки: python3 …/tools/pptx2pdf.py 1 2 3 (або 6:4,5 — лише ці слайди)."""
import unicodedata,base64,numpy as np,struct,subprocess as sp,sys,os,re,glob,shutil,zipfile,io
from PIL import Image,ImageOps
T=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,T);from wmf2png import render
SRC=os.path.join(T,'../../lectures/pptx');CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
os.makedirs('out',exist_ok=True)  # усе тимчасове й результат out/LNN.pdf — у поточній теці
def rd(d):
    open('_t.wmf','wb').write(d);render('_t.wmf','_t.png',scale=14.0)
    g=ImageOps.invert(Image.open('_t.png').convert('L'));im=Image.new('RGBA',g.size,(0,0,0,0));im.putalpha(g);b=io.BytesIO();im.save(b,'PNG');return b.getvalue()
FIT='''<script>document.querySelectorAll('div.slide').forEach(s=>{const H=s.getBoundingClientRect();s.querySelectorAll(':scope > div, :scope > table').forEach(b=>{if(!b.querySelector('p'))return;
let z=1;const low=()=>Math.max(...[...b.querySelectorAll('p')].filter(p=>p.textContent.trim()).map(p=>p.getBoundingClientRect().bottom),0);
if(b.tagName=='TABLE'){const d=parseFloat(b.dataset.h=getComputedStyle(b).getPropertyValue('--h')||0);if(d){let y=1;while(b.getBoundingClientRect().height>d*1.03&&y>.6){y-=.03;b.querySelectorAll('td').forEach(t=>t.style.zoom=y)}}}
const i=b.tagName=='TABLE'?b:b.querySelector('table')||b.firstElementChild;while(low()>H.bottom-2&&z>.5){z-=.04;i.style.zoom=z;}if(low()>H.bottom){i.style.zoom=1;z=9}if(z!=1)document.title+=' '+([...document.querySelectorAll('div.slide')].indexOf(s)+1)+':'+z.toFixed(2);})})</script>'''
def emf(d):
    """Visio: прибрати EMF+ і маски SRCPAINT (Quick Look малює їх непрозорими), крапку MT Extra -> U+02D9."""
    o=0;out=[];face={};cur=None;inv=False
    while o<len(d):
        t,s=struct.unpack_from('<II',d,o);r=bytearray(d[o:o+s]);o+=s
        if t==76 and struct.unpack_from('<I',r,40)[0]==0x5a0049:inv=not inv;continue  # XOR-напівпрозорість: суцільну заливку пропускаємо
        if inv and t in(2,3,4,5,6,7,8,27,42,43,44,54,59,60,61,62,63,64,76,85,86,87,88,89,90,91):continue
        if t==70 and r[12:16]==b'EMF+':continue
        if t==81 and struct.unpack_from('<I',r,68)[0]==0xee0086:continue
        if t==82:
            h=struct.unpack_from('<I',r,8)[0];face[h]=bytes(r[40:104]).decode('utf-16le','replace').split('\0')[0]
            if face[h]=='MT Extra':r[40:104]='Times New Roman'.encode('utf-16le').ljust(64,b'\0');r[12+23]=0
        if t==37:cur=face.get(struct.unpack_from('<I',r,8)[0],cur)
        if t==84 and cur=='MT Extra':
            n,p=struct.unpack_from('<II',r,44)
            r[p:p+2*n]=bytes(r[p:p+2*n]).replace(b'\x26\xf0',b'\xd9\x02')
        out.append(bytes(r))
    h=bytearray(out[0]);struct.pack_into('<II',h,48,sum(map(len,out)),len(out));out[0]=bytes(h);return b''.join(out)
def unwhite(m):
    """Підпис на білому тлі всередині схеми -> прозоре тло."""
    im=Image.open(io.BytesIO(base64.b64decode(m[1])))
    a=np.asarray(im.convert('RGB')).astype(float)/255;al=1-a.min(2)
    c=np.where(al[...,None]>0,(a-(1-al[...,None]))/np.maximum(al[...,None],1e-6),0)
    b=io.BytesIO();Image.fromarray((np.dstack([c,al])*255).round().astype('uint8'),'RGBA').save(b,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def idx(x):
    """Quick Look губить baseline: позначаємо індекси службовими символами, у HTML вони стають sub/sup."""
    def f(m):
        r=m[0];b=re.search(r'<a:rPr[^>]*\bbaseline="(-?\d+)',r)
        if not b or int(b[1])==0:return r
        o,c=('\ue000','\ue001') if int(b[1])<0 else ('\ue002','\ue003')
        return re.sub(r'<a:t>(.*?)</a:t>',lambda t:f'<a:t>{o}{t[1]}{c}</a:t>',r,flags=re.S)
    x=re.sub('[\U0001d400-\U0001d7ff]',lambda m:unicodedata.normalize('NFKC',m[0]),x.decode('utf8'))
    return re.sub(r'<a:r>.*?</a:r>',f,x,flags=re.S).encode('utf8')
def run(n,only=None):
    d=f'sl/L{n:02d}';shutil.rmtree(d,ignore_errors=True);os.makedirs(d)
    z=zipfile.ZipFile(glob.glob(f'{SRC}/*_{n:02d}.pptx')[0]);F={i:z.read(i) for i in z.namelist()}
    W=[i for i in F if i.endswith('.wmf')];nf=0
    for i in W:
        F[i[:-4]+'_w.png']=rd(F.pop(i));nf+=1
    for i in list(F):
        if re.fullmatch(r'ppt/slides/slide\d+\.xml',i):F[i]=idx(re.sub(rb'(<p:sld\b[^>]*?)\s+show="(?:0|false)"',rb'\1',F[i],count=1))
        if i.endswith('.emf'):F[i]=emf(F[i])
        if i.endswith('.rels'):F[i]=re.sub(rb'(media/[^"]+)\.wmf',rb'\1_w.png',F[i])
        if i=='[Content_Types].xml' and b'Extension="png"' not in F[i]:F[i]=F[i].replace(b'<Default ',b'<Default Extension="png" ContentType="image/png"/><Default ',1)
    def wr(p,G):
        with zipfile.ZipFile(p,'w',zipfile.ZIP_STORED) as o:
            for k,v in G.items():o.writestr(k,v)
    wr(f'{d}/full.pptx',F)
    P=F['ppt/presentation.xml'].decode();ids=re.findall(r'<p:sldId [^>]*?/>|<p:sldId [^>]*>.*?</p:sldId>',P,re.S)
    lst=re.search(r'<p:sldIdLst>.*?</p:sldIdLst>',P,re.S)[0];fs=[]
    for k,s in enumerate(ids,1):
        if only and k not in only:continue
        G=dict(F);G['ppt/presentation.xml']=P.replace(lst,f'<p:sldIdLst>{s}</p:sldIdLst>').encode();f=f'{d}/s{k:02d}.pptx';wr(f,G);fs.append(f)
    body='';heads=''
    for a in range(0,len(fs),6):sp.run(['qlmanage','-p','-o',d]+fs[a:a+6],capture_output=True,timeout=300)
    for f in fs:
        q=f+'.qlpreview';h=open(q+'/Preview.html',encoding='utf8').read();k=os.path.basename(f)[1:3]
        for p in glob.glob(q+'/*.pdf'):sp.run(['pdftocairo','-svg',p,p[:-3]+'svg'],check=True)
        for p in glob.glob(q+'/*.svg'):
            v=open(p,encoding='utf8').read()
            if '<image' in v and not 'mask=' in v:open(p,'w',encoding='utf8').write('<!--mix-blend-->'+re.sub(r'data:image/png;base64,([A-Za-z0-9+/=\s]+)',unwhite,v) if not v.startswith('<?xml') else re.sub(r'\?>','?><!--mix-blend-->',re.sub(r'data:image/png;base64,([A-Za-z0-9+/=\s]+)',unwhite,v),count=1))
        h=re.sub(r'(Attachment\d+)\.pdf',r'\1.svg',h);h=re.sub(r'src="(Attachment)',rf'src="s{k}.pptx.qlpreview/\1',h)
        h=re.sub(r'\bs(\d+)\b(?=["\s.])(?!\.pptx)',rf'k{k}s\1',h)
        for a,b in (('\ue000','<sub>'),('\ue001','</sub>'),('\ue002','<sup>'),('\ue003','</sup>')):h=h.replace(a,b)
        for v in {os.path.basename(p) for p in glob.glob(q+'/*.svg') if 'mix-blend' in open(p,encoding='utf8').read()[:3000]}:h=re.sub(rf'(<img[^>]*pptx\.qlpreview/{v}"[^>]*style=")',r'\1mix-blend-mode:multiply;',h)
        h=re.sub(r'(position:absolute; top:-?\d+; left:-?\d+; width:\d+; height:(\d+); border-width: 0; cells)',r'--h:\2;\1',h)
        if (n,k)==(8,'20'):h=h.replace('<div class="slide"','<style>.lh p{line-height:1.24}</style><div class="slide lh"',1).replace('class="slide lh"','class="slide" data-lh',1).replace('.lh p','[data-lh] p')
        if not heads:heads=h[:h.index('</head>')]
        W_,H_=re.search(r'div\.loading-slide \{ width: (\d+); height: (\d+)',h).groups()
        body+=re.search(r'<body[^>]*>(.*)</body>',h,re.S)[1]
        for x in glob.glob(f):os.remove(x)
    css=f'<style>@page{{size:{W_}px {H_}px;margin:0}}body{{margin:0!important}}div.slide{{margin:0!important;width:{W_}px;height:{H_}px;page-break-after:always;break-inside:avoid}}sub,sup{{font-size:66%;line-height:0}}*{{-webkit-print-color-adjust:exact}}</style>'
    open(d+'/P.html','w',encoding='utf8').write(heads+css+'</head><body>'+body+FIT+'</body></html>')
    o=f'out/L{n:02d}.pdf'
    sp.run([CH,'--headless=new','--disable-gpu',f'--user-data-dir={os.getcwd()}/chr','--allow-file-access-from-files','--no-pdf-header-footer',f'--print-to-pdf={os.getcwd()}/{o}',f'file://{os.getcwd()}/{d}/P.html'],capture_output=True,timeout=300)
    i=sp.run(['pdfinfo',o],capture_output=True,text=True).stdout
    assert body.count('<div class="slide"')==len(fs),'бракує слайдів'
    print(n,'слайдів',len(fs),'з',len(ids),'сторінок',re.findall(r'Pages: +(\d+)',i),'wmf',nf,round(os.path.getsize(o)/1e6,1),'MB',flush=True)
if __name__=='__main__':
    for a in sys.argv[1:]:
        n,_,o=a.partition(':');run(int(n),set(map(int,o.split(','))) if o else None)
