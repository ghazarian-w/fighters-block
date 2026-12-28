import zlib, struct, random, math

def hexc(h): return tuple(int(h[i:i+2],16) for i in (0,2,4))
TRANSPARENT=(0,0,0,0)

def write_png(path, px, w=100, h=100):
    raw=b''.join(b'\x00'+b''.join(struct.pack('BBBB',*px[y][x]) for x in range(w)) for y in range(h))
    def chunk(t,data):
        c=t+data; return struct.pack('>I',len(data))+c+struct.pack('>I',zlib.crc32(c)&0xffffffff)
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b''))

class Ctx:
    def __init__(self,w=100,h=100):
        self.w=w; self.h=h; self.px=[[TRANSPARENT]*w for _ in range(h)]
    def plot(self,x,y,rgb,alpha=255,clip=None):
        x=int(round(x)); y=int(round(y))
        if not (0<=x<self.w and 0<=y<self.h): return
        if clip is not None and (x,y) not in clip: return
        if alpha>=255:
            self.px[y][x]=(rgb[0],rgb[1],rgb[2],255)
        else:
            d=self.px[y][x]
            if d[3]==0:
                self.px[y][x]=(rgb[0],rgb[1],rgb[2],alpha)
            else:
                a=alpha/255.0
                self.px[y][x]=(int(rgb[0]*a+d[0]*(1-a)),int(rgb[1]*a+d[1]*(1-a)),int(rgb[2]*a+d[2]*(1-a)),255)
    def set(self,x,y,rgb): self.plot(x,y,rgb,255)
    def clear(self,x,y):
        x=int(round(x)); y=int(round(y))
        if 0<=x<self.w and 0<=y<self.h: self.px[y][x]=TRANSPARENT
    def ellipse(self,cx,cy,rx,ry,rgb,alpha=255,clip=None):
        for y in range(int(cy-ry),int(cy+ry)+1):
            dy=(y-cy)/ry if ry else 0
            if abs(dy)>1: continue
            dx=rx*math.sqrt(max(0.0,1-dy*dy))
            for x in range(int(cx-dx),int(cx+dx)+1): self.plot(x,y,rgb,alpha,clip)
    def circle(self,cx,cy,r,rgb,alpha=255,clip=None): self.ellipse(cx,cy,r,r,rgb,alpha,clip)
    def rect(self,x,y,w,h,rgb,alpha=255,clip=None):
        for yy in range(int(y),int(y+h)):
            for xx in range(int(x),int(x+w)): self.plot(xx,yy,rgb,alpha,clip)
    def poly(self,pts,rgb,alpha=255,clip=None):
        ys=[p[1] for p in pts]
        for y in range(int(min(ys)),int(max(ys))+1):
            yy=y+0.5; xs=[]
            n=len(pts)
            for i in range(n):
                x1,y1=pts[i]; x2,y2=pts[(i+1)%n]
                if (y1<=yy<y2) or (y2<=yy<y1):
                    xs.append(x1+(yy-y1)*(x2-x1)/(y2-y1))
            xs.sort()
            for i in range(0,len(xs)-1,2):
                for x in range(int(round(xs[i])),int(round(xs[i+1]))+1):
                    self.plot(x,y,rgb,alpha,clip)
    def thin_line(self,p1,p2,rgb,alpha=255,clip=None):
        x0,y0=p1; x1,y1=p2; steps=max(1,int(math.ceil(max(abs(x1-x0),abs(y1-y0)))))
        for i in range(steps+1):
            self.plot(x0+(x1-x0)*i/steps, y0+(y1-y0)*i/steps, rgb, alpha, clip)
    def line(self,p1,p2,r,rgb,alpha=255,clip=None):
        x0,y0=p1; x1,y1=p2; steps=max(2,int(math.ceil(max(abs(x1-x0),abs(y1-y0))))*2)
        for i in range(steps+1):
            self.circle(x0+(x1-x0)*i/steps, y0+(y1-y0)*i/steps, r, rgb, alpha, clip)
    def path(self,pts,r,rgb,alpha=255,clip=None):
        for a,b in zip(pts,pts[1:]): self.line(a,b,r,rgb,alpha,clip)
    def mask(self):
        return {(x,y) for y in range(self.h) for x in range(self.w) if self.px[y][x][3]>0}
    def outline(self,rgb,mask=None):
        m=mask or self.mask()
        for (x,y) in list(m):
            for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if (nx,ny) not in m:
                    self.set(x,y,rgb); break
    def speckle(self,mask,colors,n,seed=1):
        rnd=random.Random(seed); pts=list(mask)
        # sample only interior-ish points
        for _ in range(n):
            x,y=rnd.choice(pts); self.plot(x,y,rnd.choice(colors),255,mask)

def C(h): return hexc(h)

import os, subprocess

# ============================================================
# Heroes v6: built ON the original sprites (Quin av2 / Selphie av4).
# Same faces, limbs, shading and silhouettes as the originals;
# palette remapped per character + accessories drawn on top,
# positioned from landmarks measured on the base sprite itself.
# ============================================================

def load_base(path):
    raw = subprocess.run(['convert', path, '-depth', '8', 'rgba:-'], capture_output=True, check=True).stdout
    px = []
    i = 0
    for y in range(100):
        row = []
        for x in range(100):
            row.append((raw[i], raw[i+1], raw[i+2], raw[i+3])); i += 4
        px.append(row)
    return px

def lum(rgb): return 0.299*rgb[0] + 0.587*rgb[1] + 0.114*rgb[2]
def ramp(old, main_old, target):
    s = lum(old) / max(1.0, lum(main_old))
    f = s ** 0.65
    return tuple(max(0, min(255, int(round(target[k]*f)))) for k in range(3))

def hx(h): return tuple(int(h[i:i+2],16) for i in (0,2,4))

def star_pts(cx,cy,R,r,rot=0.0):
    pts=[]
    for i in range(8):
        a=rot+i*3.14159/4
        rad=R if i%2==0 else r
        pts.append((cx+rad*math.cos(a),cy+rad*math.sin(a)))
    return pts

# category source colours per base
QUIN_SKIN = ['FDFBE8','FFDAC8','EBB7A3','F0B17B','AD857C','DAAC83']
QUIN_HAIR = ['CC864B','A85F46','E8C66F','F3DA9B']
QUIN_OUT  = ['78353D','7A5C64','471968','3B256F']
QUIN_OUT2 = ['AB8BA1','806F81']
QUIN_SHOE = ['2A2A2A','222126','4A484E','030303']
SEL_SKIN = ['FDFBE8','FFDAC8','EBB7A3','997D60','63482E']
SEL_HAIR = ['9FBBD1','688FA8','CEE1F0']
SEL_OUT  = ['0389FF','0079E3','36457A','0874C7','0061F2','007FE0','0071D4']
SEL_FLAME= ['E8000C','FF9421','FF5900','8A060C']

def recolor(px, base, skin_t, hair_t, out_t, out2_t=None, shoe_t=None, flame_t=None, bald=False, hair_extra=False, split_hair=False, keep_ahoge=False):
    if base == 'quin':
        cats = [(QUIN_SKIN, hx('FDFBE8'), skin_t), (QUIN_HAIR, hx('CC864B'), hair_t),
                (QUIN_OUT, hx('78353D'), out_t)]
        if out2_t: cats.append((QUIN_OUT2, hx('AB8BA1'), out2_t))
        if shoe_t: cats.append((QUIN_SHOE, hx('2A2A2A'), shoe_t))
        cmap = {}
        for lst, main_old, tgt in cats:
            for h in lst: cmap[hx(h)] = (main_old, tgt)
        if hair_extra:  # lilac palette colours double as hair-tip shading on Quin
            for h in ('806F81','AB8BA1','45557B'): cmap[hx(h)] = (hx('806F81'), hair_t)
        for h in ('1033E4','383A73'): cmap[hx(h)] = ('exact', (42,42,42))
    else:
        cats = [(SEL_SKIN, hx('FDFBE8'), skin_t), (SEL_HAIR, hx('9FBBD1'), hair_t),
                (SEL_OUT, hx('0389FF'), out_t)]
        cmap = {}
        for lst, main_old, tgt in cats:
            for h in lst: cmap[hx(h)] = (main_old, tgt)
        if flame_t:
            for h in SEL_FLAME: cmap[hx(h)] = ('exact', flame_t)
    out = []
    for y in range(100):
        row = []
        for x in range(100):
            r,g,b,a = px[y][x]
            if a == 0:
                row.append((r,g,b,0)); continue
            key = (r,g,b)
            if split_hair and base == 'quin' and y < 62 and key in (hx('806F81'), hx('AB8BA1'), hx('45557B')):
                nr,ng,nb = ramp(key, hx('806F81'), hair_t)
                row.append((nr,ng,nb,255)); continue
            if key in cmap:
                main_old, tgt = cmap[key]
                if base == 'quin' and key in [hx(h) for h in QUIN_HAIR] and y < 14 and 43 <= x <= 59 and not keep_ahoge:
                    row.append((0,0,0,0)); continue          # erase the ahoge curl
                if bald and key in [hx(h) for h in QUIN_HAIR] and y < 26 and 38 <= x <= 62:
                    row.append((skin_t[0], skin_t[1], skin_t[2], 255)); continue
                if main_old == 'exact':
                    row.append((tgt[0], tgt[1], tgt[2], 255))
                else:
                    nr,ng,nb = ramp(key, main_old, tgt)
                    row.append((nr,ng,nb,255))
            else:
                row.append((r,g,b,a))
        out.append(row)
    return out

def bbox_of(px, colors, ymin=0, ymax=100, xmin=0):
    cols = set(colors); pts = []
    for y in range(ymin, ymax):
        for x in range(xmin, 100):
            r,g,b,a = px[y][x]
            if a > 0 and (r,g,b) in cols: pts.append((x,y))
    if not pts: return (40,20,60,50)
    return (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))

def landmarks(px, base):
    if base == 'quin':
        face = bbox_of(px, [hx(h) for h in QUIN_SKIN], 8, 58)
        prop = bbox_of(px, [hx('1033E4'), hx('383A73')], 42, 82, 62)  # bottle only: right-mid region
    else:
        face = bbox_of(px, [hx(h) for h in SEL_SKIN], 8, 58)
        prop = bbox_of(px, [hx(h) for h in SEL_FLAME])
    fx0,fy0,fx1,fy1 = face
    return {
        'fcx': (fx0+fx1)//2, 'face': face,
        'ex1': int(fx0 + 0.30*(fx1-fx0)), 'ex2': int(fx0 + 0.70*(fx1-fx0)),
        'ey': int(fy0 + 0.55*(fy1-fy0)),
        'necky': fy1 + 4, 'shouldery': fy1 + 9,
        'lh': (fx0-6, fy1+16), 'rh': (fx1+6, fy1+16),
        'prop': prop, 'pcx': (prop[0]+prop[2])//2, 'pcy': (prop[1]+prop[3])//2,
    }

def ctx_from(px):
    c = Ctx(); c.px = [row[:] for row in px]; return c

def P(c,pts,col): c.poly(pts,col)
def L(c,a,b,r,col): c.line(a,b,r,col)
def E(c,cx,cy,rx,ry,col): c.ellipse(cx,cy,rx,ry,col)
def R(c,x,y,w,h,col): c.rect(x,y,w,h,col)
def ring(c,cx,cy,rx,ry,r,col,n=20):
    for t in range(n):
        a=t/n*6.283; c.circle(cx+rx*math.cos(a), cy+ry*math.sin(a), r, col)

QUIN = load_base('img/preview/av2.png')
SEL  = load_base('img/preview/av4.png')
QL = landmarks(QUIN,'quin'); SL = landmarks(SEL,'sel')

EDGE = hx('483A31')
def finish(c, edge=EDGE):
    c.outline(edge); return c

# ---------- Emily Dickinson (Selphie base, white dress) ----------
def emily():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('5D3A26'),hx('F8F6F0'),flame_t=hx('D8D2C0'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]
    c.thin_line((fcx,fy0-2),(fcx,fy0+10),hx('FDFBE8'))                 # centre parting
    x0,y0,x1,y1 = lm['prop']                                           # envelope over the flame hand
    P(c,[(x0-4,y0-2),(x1+5,y0+2),(x1+3,y1+5),(x0-2,y1+1)],hx('EFE3C2'))
    c.thin_line((x0-2,y0+1),((x0+x1)//2,(y0+y1)//2),EDGE); c.thin_line((x1+3,y0+3),((x0+x1)//2,(y0+y1)//2),EDGE)
    lh = lm['lh']                                                      # quill in the other hand
    P(c,[(lh[0],lh[1]),(lh[0]-8,lh[1]-26),(lh[0]-1,lh[1]-30),(lh[0]+6,lh[1]-4)],hx('F8F6F0'))
    c.thin_line((lh[0]+1,lh[1]-3),(lh[0]-4,lh[1]-24),hx('9A9AA8'))
    L(c,(7,30),(19,30),1,EDGE); L(c,(5,45),(15,45),1,EDGE)            # em-dashes
    return finish(c)

# ---------- The Bard (Quin base, doublet + ruff + skull) ----------
def bard():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('6A4632'),hx('7A2E35'),hx('4A3423'),hx('2A2320'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']
    ring(c, fcx, lm['necky']+1, 15, 4, 3, hx('F4EFE2'), 11)            # ruff
    for dy in (12,19): c.circle(fcx, lm['necky']+dy, 2, hx('D9A441'))
    pcx,pcy = lm['pcx'], lm['pcy']                                     # skull over the ink bottle
    c.circle(pcx,pcy-2,8,hx('F0EAD8')); R(c,pcx-5,pcy+4,10,5,hx('F0EAD8'))
    E(c,pcx-4,pcy-3,3,3,EDGE); E(c,pcx+4,pcy-3,3,3,EDGE); c.set(pcx,pcy+2,EDGE)
    for dx in (-3,0,3): c.thin_line((pcx+dx,pcy+6),(pcx+dx,pcy+8),EDGE)
    lh = lm['lh']                                                      # quill raised
    P(c,[(lh[0],lh[1]),(lh[0]-7,lh[1]-28),(lh[0],lh[1]-32),(lh[0]+7,lh[1]-5)],hx('F8F6F0'))
    c.thin_line((lh[0],lh[1]-2),(lh[0]-3,lh[1]-26),hx('9A9AA8'))
    return finish(c)

# ---------- The Slam Poet (Quin base, beret + hoodie + mic) ----------
def slam():
    px = recolor(QUIN,'quin',hx('8A5A3B'),hx('1A1410'),hx('2E7D8C'),hx('2C3A5E'),hx('E8E4DA'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]
    P(c,[(fcx-21,fy0+3),(fcx-4,fy0-11),(fcx+18,fy0-9),(fcx+20,fy0+1),(fcx-14,fy0+5)],hx('23232E'))  # backwards beret
    P(c,[(fcx-24,fy0+5),(fcx-14,fy0+3),(fcx-14,fy0+8),(fcx-24,fy0+10)],hx('23232E'))
    P(c,[(fcx-14,lm['shouldery']+16),(fcx+14,lm['shouldery']+16),(fcx+15,lm['shouldery']+25),(fcx-15,lm['shouldery']+25)],hx('2E7D8C'))  # hoodie hem
    R(c,fcx-8,lm['shouldery']+10,16,9,hx('1F5A66'))
    c.thin_line((fcx-5,lm['necky']+2),(fcx-7,lm['necky']+10),hx('FFFFFF')); c.thin_line((fcx+5,lm['necky']+2),(fcx+7,lm['necky']+10),hx('FFFFFF'))
    pcx,pcy = lm['pcx'], lm['pcy']                                     # microphone over the bottle
    L(c,(pcx-5,pcy+9),(pcx+1,pcy-4),2,hx('1A1A22'))
    c.circle(pcx+2,pcy-9,6,hx('9AA3AD'))
    for (x,y) in [(pcx-1,pcy-11),(pcx+2,pcy-12),(pcx+5,pcy-10),(pcx,pcy-8)]: c.set(x,y,EDGE)
    lh = lm['lh']                                                      # snapping hand
    for a,b in [((lh[0]-4,lh[1]-3),(lh[0]-10,lh[1]-9)),((lh[0],lh[1]-5),(lh[0]-2,lh[1]-13)),((lh[0]+4,lh[1]-3),(lh[0]+8,lh[1]-10))]:
        L(c,a,b,1,hx('FFD75E'))
    return finish(c)

# ---------- Sappho (Selphie base, laurel + sash + lyre) ----------
def sappho():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('241A14'),hx('F2E8D5'),flame_t=hx('8A6A34'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]
    P(c,[(fcx-10,lm['necky']),(fcx+12,lm['necky']+10),(fcx+10,lm['necky']+20),(fcx-12,lm['necky']+10)],hx('6A3D8C'))  # sash
    for dx,dy in [(-14,7),(-7,1),(0,-1),(7,1),(14,7)]:                # laurel leaves
        E(c,fcx+dx,fy0+6+dy,4,2,hx('D9A441'))
    x0,y0,x1,y1 = lm['prop']                                           # lyre over the flame
    P(c,[(x0-3,y0-5),(x0+1,y0-5),(x0+1,y1+4),(x0-3,y1+4)],hx('8A6A34'))
    P(c,[(x1-1,y0-5),(x1+3,y0-5),(x1+3,y1+4),(x1-1,y1+4)],hx('8A6A34'))
    R(c,x0-3,y0-5,(x1-x0)+6,4,hx('8A6A34')); E(c,(x0+x1)//2,y1+4,10,4,hx('8A6A34'))
    for xx in range(x0+3,x1,4): c.thin_line((xx,y0+1),(xx,y1+1),hx('E8E2D0'))
    lh = lm['lh']                                                      # papyrus scroll, other hand
    P(c,[(lh[0]-12,lh[1]-4),(lh[0]+4,lh[1]),(lh[0]+2,lh[1]+16),(lh[0]-14,lh[1]+12)],hx('EFE3C2'))
    c.circle(lh[0]-12,lh[1]+4,3,hx('EFE3C2')); c.circle(lh[0]+3,lh[1]+8,3,hx('EFE3C2'))
    return finish(c)

# ---------- The Meter Maid (Quin base, cap + navy uniform) ----------
def meter():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('6A4632'),hx('26355E'),hx('1A2440'),hx('101014'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx1 = lm['face'][2]
    P(c,[(fx1-2,fy0+3),(fx1+10,fy0+11),(fx1+6,fy0+33),(fx1-4,fy0+25)],hx('6A4632'))   # ponytail
    P(c,[(fcx-20,fy0+1),(fcx+20,fy0+1),(fcx+18,fy0-9),(fcx,fy0-14),(fcx-18,fy0-9)],hx('26355E'))  # peaked cap
    E(c,fcx,fy0+2,20,4,hx('1A2440'))
    c.circle(fcx,fy0-5,3,hx('D9A441'))
    P(c,[(fcx-5,lm['necky']),(fcx+5,lm['necky']),(fcx,lm['necky']+11)],hx('FFFFFF'))
    P(c,[(fcx-2,lm['necky']+2),(fcx+2,lm['necky']+2),(fcx+1,lm['necky']+13),(fcx-1,lm['necky']+13)],hx('C1272D'))
    x0,y0,x1,y1 = lm['prop']                                           # ticket pad over the bottle
    P(c,[(x0-4,y0-3),(x1+5,y0+1),(x1+3,y1+4),(x0-2,y1)],hx('F2E38A'))
    c.thin_line((x0-1,y0+4),(x1+1,y0+6),hx('C1272D')); c.thin_line((x0-1,y0+9),(x1,y0+11),hx('8A7A4A'))
    lh = lm['lh']                                                      # whistle + chain, other hand
    P(c,[(lh[0]-2,lh[1]-12),(lh[0]+7,lh[1]-14),(lh[0]+7,lh[1]-7),(lh[0]-1,lh[1]-6)],hx('C9CED9'))
    for i in range(4): c.circle(lh[0]+5, lh[1]-3+i*6, 1, hx('D9A441'))
    return finish(c)

# ---------- Captain Outline (Quin base, glasses + epaulettes + scroll/ruler) ----------
def captain():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('4A3A28'),hx('2E5A74'),hx('2A3444'),hx('1E1E24'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    R(c,fx0-3,lm['shouldery']-2,14,5,hx('D9A441')); R(c,fx1-11,lm['shouldery']-2,14,5,hx('D9A441'))
    for xx in (fx0,fx0+4,fx1-8,fx1-4): c.thin_line((xx,lm['shouldery']+3),(xx,lm['shouldery']+6),hx('D9A441'))
    for dy in (12,19): c.circle(fcx, lm['necky']+dy, 2, hx('D9A441'))
    x0,y0,x1,y1 = lm['prop']                                           # rolled chart over the bottle
    P(c,[(x0-3,y0-7),(x1+3,y0-5),(x1+1,y1+13),(x0-1,y1+11)],hx('EFE3C2'))
    E(c,(x0+x1)//2,y0-6,6,3,hx('D9C9A3'))
    lh = lm['lh']                                                      # ruler in the other hand
    R(c,lh[0]-2,lh[1]-6,5,30,hx('E8CF9E'))
    for yy in range(lh[1],lh[1]+22,6): c.thin_line((lh[0]-2,yy),(lh[0]+1,yy),EDGE)
    finish(c)
    for ex in (lm['ex1'],lm['ex2']):                                   # glasses after outline
        pts=[(ex+5*math.cos(t/12*6.283),lm['ey']+5*math.sin(t/12*6.283)) for t in range(12)]
        for i in range(12): c.thin_line(pts[i],pts[(i+1)%12],EDGE)
    c.thin_line((lm['ex1']+5,lm['ey']),(lm['ex2']-5,lm['ey']),EDGE)
    return c

# ---------- Ghostwriter (Selphie base as a sheet ghost) ----------
def ghost():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('F4F7FA'),hx('F8FAFC'),flame_t=hx('FFFFFF'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']
    ob = bbox_of(px,[hx('F8FAFC')],80,100)                             # dress hem span
    P(c,[(ob[0],84),(ob[2],84),(ob[2]-2,96),(fcx+8,89),(fcx,97),(fcx-8,89),(ob[0]+2,96)],hx('F4F7FA'))  # wavy ghost hem
    x0,y0,x1,y1 = lm['prop']                                           # manuscript page over the flame
    P(c,[(x0-4,y0-2),(x1+5,y0+2),(x1+3,y1+5),(x0-2,y1+1)],hx('FFFFFF'))
    for yy in (y0+6,y0+11,y0+16): c.thin_line((x0,y0+yy-y0),(x1,y0+yy-y0+2),hx('5A6478'))
    c.thin_line((x0-2,y0+1),((x0+x1)//2,(y0+y1)//2),EDGE); c.thin_line((x1+3,y0+3),((x0+x1)//2,(y0+y1)//2),EDGE)
    lh = lm['lh']                                                      # quill, other hand
    P(c,[(lh[0],lh[1]),(lh[0]-7,lh[1]-26),(lh[0],lh[1]-30),(lh[0]+6,lh[1]-4)],hx('FFFFFF'))
    c.thin_line((lh[0]+1,lh[1]-3),(lh[0]-3,lh[1]-24),hx('5A6A7A'))
    return finish(c, hx('5A6A7A'))

# ---------- Mary Sue, the Muse (Selphie base, gold + torch) ----------
def marysue():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('E8B73A'),hx('FDF6E3'),flame_t=hx('8A5A34'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]
    L(c,(fcx-14,fy0+5),(fcx+14,fy0+5),1,hx('D9A441'))                   # circlet
    E(c,fcx,fy0+6,3,4,hx('7FD4FF'))
    pcx,pcy = lm['pcx'], lm['pcy']                                     # torch over the flame hand
    L(c,(pcx-3,pcy+6),(pcx+1,pcy-8),2,hx('8A5A34'))
    P(c,[(pcx-6,pcy-8),(pcx+8,pcy-8),(pcx+4,pcy-26),(pcx-2,pcy-17)],hx('F28A2E'))
    P(c,[(pcx-3,pcy-9),(pcx+5,pcy-9),(pcx+2,pcy-20)],hx('FFD75E'))
    finish(c)
    for (x,y,Rr) in [(10,22,5),(90,16,6),(88,80,5)]:
        c.poly(star_pts(x,y,Rr,Rr*0.35,0.4),hx('FFD75E')); c.circle(x,y,1,hx('FFFFFF'))
    return c

# ---------- Professor Strunk (Quin base, bald + spectacles + pointer) ----------
def strunk():
    px = recolor(QUIN,'quin',hx('F2D7C0'),hx('B9B9BD'),hx('333841'),hx('26262E'),hx('14141A'),bald=True)
    c = ctx_from(px); lm = QL; fcx = lm['fcx']
    P(c,[(fcx-4,lm['necky']),(fcx-11,lm['necky']-4),(fcx-11,lm['necky']+3)],hx('A62B2B'))   # bowtie
    P(c,[(fcx+4,lm['necky']),(fcx+11,lm['necky']-4),(fcx+11,lm['necky']+3)],hx('A62B2B'))
    c.circle(fcx,lm['necky'],2,hx('A62B2B'))
    c.path([(fcx+4,lm['necky']+9),(fcx+10,lm['necky']+14),(fcx+12,lm['necky']+19)],1,hx('D9A441'))
    c.circle(fcx+12,lm['necky']+23,5,hx('D9A441')); c.circle(fcx+12,lm['necky']+23,3,hx('F8F4E8'))
    pcx,pcy = lm['pcx'], lm['pcy']                                     # ruler pointer over the bottle
    P(c,[(pcx-4,pcy+4),(pcx+22,pcy-11),(pcx+24,pcy-6),(pcx-2,pcy+9)],hx('E8CF9E'))
    for xx in (pcx+6,pcx+11,pcx+16): c.thin_line((xx,pcy-3-(xx-pcx)//3),(xx,pcy+1-(xx-pcx)//3),EDGE)
    lh = lm['lh']                                                      # red pencil, other hand
    L(c,lh,(lh[0]-5,lh[1]+16),2,hx('A62B2B'))
    P(c,[(lh[0]-5,lh[1]+16),(lh[0]-7,lh[1]+22),(lh[0]-2,lh[1]+20)],hx('E8CF9E'))
    finish(c)
    for ex in (lm['ex1'],lm['ex2']):                                   # spectacles + bushy brows
        x0,y0 = ex-7, lm['ey']-6
        c.thin_line((x0,y0),(x0+14,y0),EDGE); c.thin_line((x0,y0+11),(x0+14,y0+11),EDGE)
        c.thin_line((x0,y0),(x0,y0+11),EDGE); c.thin_line((x0+14,y0),(x0+14,y0+11),EDGE)
    c.thin_line((lm['ex1']+7,lm['ey']),(lm['ex2']-7,lm['ey']),EDGE)
    L(c,(lm['ex1']-6,lm['ey']-9),(lm['ex1']+6,lm['ey']-11),2,hx('B9B9BD'))
    L(c,(lm['ex2']+6,lm['ey']-9),(lm['ex2']-6,lm['ey']-11),2,hx('B9B9BD'))
    return c

# ---------- Beta the Reader (Selphie base, cardigan + magnifier + notebook) ----------
def beta():
    px = recolor(SEL,'sel',hx('E0AA76'),hx('6A3D2B'),hx('D9A13B'),flame_t=hx('FFFFFF'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]
    c.circle(fcx+15,fy0-7,7,hx('6A3D2B'))                               # messy bun
    R(c,fcx+11,fy0-13,9,9,hx('FFD75E')); c.thin_line((fcx+13,fy0-9),(fcx+18,fy0-9),hx('5A5A6A'))
    P(c,[(fcx-5,lm['necky']),(fcx+5,lm['necky']),(fcx,lm['necky']+13)],hx('FFFFFF'))      # tee
    x0,y0,x1,y1 = lm['prop']                                           # notebook over the flame hand
    P(c,[(x0-4,y0-2),(x1+5,y0+2),(x1+3,y1+5),(x0-2,y1+1)],hx('FFFFFF'))
    c.thin_line((x0,y0+7),(x1,y0+9),hx('8A8FA8')); c.thin_line((x0,y0+12),(x1-2,y0+14),hx('8A8FA8'))
    for yy in (y0+3,y0+8,y0+13): c.circle(x0-1,yy,1,EDGE)
    lh = lm['lh']                                                      # magnifying glass, other hand
    mcx,mcy = lm['face'][0]-16, fy0+20
    L(c,lh,(mcx+6,mcy+9),3,hx('5D3A1C'))
    c.circle(mcx,mcy,10,hx('BFE3F2'),alpha=90)
    for (x,y,col) in [(fcx-12,lm['necky']+14,hx('FF9ECF')),(fcx+6,lm['necky']+22,hx('FFD75E'))]:  # sticky notes
        R(c,x,y,9,9,col); c.thin_line((x+2,y+4),(x+7,y+4),hx('5A5A6A'))
    finish(c)
    ring(c,mcx,mcy,10,10,2,EDGE,22)
    c.thin_line((mcx-6,mcy-7),(mcx-2,mcy-10),hx('FFFFFF'),alpha=220)
    return c

# ---------- Slam Poet v3: whole new look (snapback, tee, chain, notebook) ----------
def slam_v3():
    px = recolor(QUIN,'quin',hx('8A5A3B'),hx('14100E'),hx('1E222B'),hx('2C3A5E'),hx('D93A2E'),split_hair=True)
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fy1 = lm['face'][3]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    for yy in range(0, fy1+3):  # scrub outfit-colour leaks inside the hair silhouette
        for xx in range(100):
            r,g,b,a = c.px[yy][xx]
            if a > 0 and g > r+25 and g > 90 and b > 70:
                c.px[yy][xx] = (20,16,14,255)
    E(c,fcx-2,fy0-4,20,10,hx('C1272D'))                                                              # backwards snapback dome
    P(c,[(fcx-24,fy0+2),(fcx-12,fy0+1),(fcx-12,fy0+5),(fcx-24,fy0+6)],hx('A61E28'))                   # flat brim at the back
    c.circle(fcx-2,fy0-13,2,hx('F8F4E8'))
    c.thin_line((fcx-2,fy0-12),(fcx-12,fy0-3),hx('8A1A24')); c.thin_line((fcx-2,fy0-12),(fcx+8,fy0-3),hx('8A1A24'))
    R(c,fcx-8,lm['necky']+9,16,3,hx('F8F4E8'))                                                        # tee print bars
    R(c,fcx-5,lm['necky']+14,10,2,hx('D9A441'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # mic held up
    L(c,(pcx-2,pcy+9),(pcx-5,pcy-11),3,hx('14141C'))
    c.circle(pcx-6,pcy-15,6,hx('9AA3AD'))
    for (x,y) in [(pcx-8,pcy-17),(pcx-5,pcy-18),(pcx-2,pcy-16),(pcx-7,pcy-13)]: c.set(x,y,EDGE)
    lh = lm['lh']                                                                                      # notebook of rhymes, other hand
    P(c,[(lh[0]-12,lh[1]-6),(lh[0]+3,lh[1]-4),(lh[0]+1,lh[1]+12),(lh[0]-14,lh[1]+10)],hx('F4EFE2'))
    c.thin_line((lh[0]-10,lh[1]-1),(lh[0]+1,lh[1]),hx('5A6478')); c.thin_line((lh[0]-10,lh[1]+4),(lh[0],lh[1]+5),hx('5A6478'))
    c.thin_line((lh[0]-12,lh[1]-6),(lh[0]-13,lh[1]+10),hx('26355E'))
    finish(c, hx('14202A'))
    for t in range(9):                                                                                 # gold chain arc
        a=t/8*3.14159; c.circle(fcx+9*math.cos(a), lm['necky']+2+8*math.sin(a), 1, hx('D9A441'))
    P(c,[(fcx-5,fy1-6),(fcx+5,fy1-6),(fcx+3,fy1-1),(fcx-3,fy1-1)],hx('FFFFFF'))                      # grin, one gold tooth
    R(c,fcx-5,fy1-6,3,3,hx('FFD75E'))
    ring(c,fx0-1,lm['ey']+7,2,2,1,hx('D9A441'),8)                                                     # hoop earring
    for a,b in [((lh[0]-6,lh[1]-12),(lh[0]-11,lh[1]-17)),((lh[0],lh[1]-13),(lh[0]-1,lh[1]-19))]:      # snap ticks
        L(c,a,b,1,hx('FFD75E'))
    return c

# ---------- G.L.A.D.O.S. (Quin base, tin-can robot, Editing) ----------
def glados():
    px = recolor(QUIN,'quin',hx('C9CED9'),hx('9AA8BC'),hx('7E97B8'),hx('5E748F'),hx('2A3444'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fy1 = lm['face'][3]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    by = lm['shouldery']+19                                                                                 # waist of the can torso
    P(c,[(fcx-13,lm['shouldery']),(fcx+13,lm['shouldery']),(fcx+15,lm['shouldery']+12),(fcx+15,by),(fcx-15,by),(fcx-15,lm['shouldery']+12)],hx('84A3C4'))  # cylindrical can torso
    P(c,[(fcx,lm['shouldery']),(fcx+13,lm['shouldery']),(fcx+15,lm['shouldery']+12),(fcx+15,by),(fcx,by)],hx('67809F'))  # right shade
    P(c,[(fcx-11,lm['shouldery']+2),(fcx-6,lm['shouldery']+2),(fcx-6,by-2),(fcx-11,by-2)],hx('B9C9DC'))  # left highlight
    for yy in (lm['shouldery']+6, by-6):                                                                  # riveted bands
        c.thin_line((fcx-14,yy),(fcx+14,yy),hx('4A5E78'))
        for xx in range(fcx-12,fcx+13,5): c.circle(xx,yy,1,hx('D8E2EE'))
    R(c,fcx-7,lm['shouldery']+8,14,5,hx('E8B73A'))                                                       # amber nameplate
    for i in range(3): c.thin_line((fcx-5+i*5,lm['shouldery']+10),(fcx-3+i*5,lm['shouldery']+10),hx('14161C'))
    c.circle(fcx,lm['shouldery']+16,6,hx('2A3444')); c.circle(fcx,lm['shouldery']+16,4,hx('7FE08A'))      # glowing chest core
    for (sx,ex) in [(fx0-2,lm['lh'][0]),(fx1+2,lm['rh'][0])]:                                            # shoulder pads + elbow joints
        R(c,sx-7,lm['shouldery']-2,14,8,hx('93A9C4'))
        c.thin_line((sx-7,lm['shouldery']+5),(sx+7,lm['shouldery']+5),hx('4A5E78'))
        jy = (lm['shouldery']+lm['lh'][1])//2 if sx<fcx else (lm['shouldery']+lm['rh'][1])//2
        jx = (sx+ex)//2
        c.circle(jx,jy,4,hx('5E748F'))
    for hx_ in (lm['lh'],lm['rh']):                                                                      # pincer claws
        P(c,[(hx_[0]-2,hx_[1]+2),(hx_[0]-7,hx_[1]+8),(hx_[0]-1,hx_[1]+9)],hx('2A3444'))
        P(c,[(hx_[0]+2,hx_[1]+2),(hx_[0]+7,hx_[1]+7),(hx_[0]+3,hx_[1]+9)],hx('2A3444'))
    R(c,36,91,14,6,hx('2A3444')); R(c,50,91,14,6,hx('2A3444'))                                           # boxy boots
    c.thin_line((36,93),(50,93),hx('8A93A5')); c.thin_line((50,93),(64,93),hx('8A93A5'))
    R(c,fcx-17,fy0-2,34,fy1-fy0+3,hx('B9C4D4'))                                                           # can head
    P(c,[(fcx+6,fy0-2),(fcx+17,fy0-2),(fcx+17,fy1+1),(fcx+6,fy1+1)],hx('8A9AB4'))                        # head right shade
    E(c,fcx,fy0-2,18,6,hx('DCE3EE'))                                                                     # top rim
    for sx in (fcx-12,fcx+12): c.thin_line((sx,fy0+1),(sx,fy1),hx('67809F'))                            # head seams
    for sx in (fcx-19,fcx+19):                                                                           # big side bolts
        c.circle(sx,lm['ey'],5,hx('8A93A5')); c.circle(sx,lm['ey'],3,hx('5A637A'))
        c.thin_line((sx-3,lm['ey']),(sx+3,lm['ey']),hx('232833')); c.thin_line((sx,lm['ey']-3),(sx,lm['ey']+3),hx('232833'))
    R(c,fcx-13,lm['ey']-4,26,8,hx('14161C'))                                                             # visor
    for yy in (fy1-12,fy1-9,fy1-6): c.thin_line((fcx-7,yy),(fcx+7,yy),hx('2A3444'))                      # mouth vent slots
    R(c,fcx-2,fy0-12,4,7,hx('8A93A5')); c.circle(fcx,fy0-13,4,hx('DCE3EE')); c.circle(fcx,fy0-13,2,hx('C1272D'))  # top knob / beacon
    kx = fcx+24                                                                                          # wind-up key at the side
    L(c,(fcx+15,lm['shouldery']+10),(kx-2,lm['shouldery']+10),2,hx('5A637A'))
    ring(c,kx+2,lm['shouldery']+6,3,3,1,hx('8A93A5'),10); ring(c,kx+2,lm['shouldery']+14,3,3,1,hx('8A93A5'),10)
    finish(c, hx('2A3444'))
    R(c,fcx-10,lm['ey']-1,20,3,hx('7FE0FF'))                                                             # glowing visor bar
    for ex in (lm['ex1'],lm['ex2']): c.circle(ex,lm['ey'],1,hx('FFFFFF'))
    c.circle(fcx,lm['shouldery']+16,2,hx('D9FFD9'))                                                      # core highlight
    return c

# ---------- Rose, Seer of Light (Selphie base, Homestuck-inspired, Prose) ----------
def rose():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('C9A86A'),hx('C9932B'),flame_t=hx('3A3F4A'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    P(c,[(fx0-5,fy0+10),(fx0,fy0+12),(fx0+1,84),(fx0-7,84)],hx('B98F3E'))                              # long front locks
    P(c,[(fx1+5,fy0+10),(fx1,fy0+12),(fx1-1,84),(fx1+7,84)],hx('B98F3E'))
    scx,scy = fcx, lm['necky']+11                                                                      # sun of Light on the chest
    c.circle(scx,scy,6,hx('F6D365'))
    for t in range(8):
        a=t/8*6.283; c.thin_line((scx+7*math.cos(a),scy+7*math.sin(a)),(scx+11*math.cos(a),scy+11*math.sin(a)),hx('F6D365'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # knitting needles, crossed
    L(c,(pcx-12,pcy-14),(pcx+6,pcy+10),1,hx('8A93A5')); L(c,(pcx+10,pcy-12),(pcx-6,pcy+8),1,hx('8A93A5'))
    lh = lm['lh']                                                                                      # ball of yarn, other hand
    c.circle(lh[0]-2,lh[1]+2,5,hx('9A4A6A'))
    c.thin_line((lh[0]-6,lh[1]),(lh[0]+2,lh[1]+4),hx('6E334C')); c.thin_line((lh[0]-4,lh[1]+5),(lh[0]+3,lh[1]+1),hx('6E334C'))
    return finish(c)

# ---------- Mr. Riddle (Quin base, Batman-villain riff, Poetry) ----------
def qmark(c,x,y,col):
    pts=[(x-2,y-4),(x+2,y-5),(x+3,y-1),(x,y+2),(x,y+4)]
    for i in range(len(pts)-1): L(c,pts[i],pts[i+1],1,col)
    c.circle(x,y+6,1,col)

def riddle():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('2A2018'),hx('1E7A34'),hx('14532A'),hx('101010'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]
    E(c,fcx,fy0-7,13,10,hx('1E222B'))                                                                  # bowler dome
    E(c,fcx,fy0+1,21,5,hx('14161C'))                                                                  # bowler brim
    qmark(c,fcx-8,lm['necky']+14,hx('0E3D1C')); qmark(c,fcx+9,lm['necky']+21,hx('0E3D1C'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # cane with a "?" head
    L(c,(pcx-2,pcy+12),(pcx+2,pcy-8),2,hx('5D3A1C'))
    c.circle(pcx+2,pcy-12,4,hx('D9A441')); c.circle(pcx+2,pcy-12,2,hx('1E7A34'))
    finish(c)
    ex1,ex2,ey = lm['ex1'],lm['ex2'],lm['ey']                                                          # domino mask
    P(c,[(ex1-8,ey-4),(ex2+8,ey-4),(ex2+7,ey+4),(ex1-7,ey+4)],hx('14161C'))
    for ex in (ex1,ex2):
        E(c,ex,ey,3,2,hx('FFFFFF')); c.circle(ex,ey,1,hx('14161C'))
    return c

# ---------- Albus the Rewriter (Quin base, per the manga cover, Editing) ----------
def albus():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('DCE3EE'),hx('7FB3C8'),hx('23262E'),hx('14161C'),keep_ahoge=True)
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    P(c,[(fx0-10,lm['shouldery']),(fx0-2,lm['shouldery']),(fx0-4,86),(fx0-13,80)],hx('F2F0EA'))       # white cape, left fall
    P(c,[(fx1+10,lm['shouldery']),(fx1+2,lm['shouldery']),(fx1+4,86),(fx1+13,80)],hx('E8E4D8'))       # white cape, right fall
    c.circle(fcx,lm['necky']+2,3,hx('D9A441'))                                                         # cape clasp
    L(c,(fcx-9,lm['necky']+1),(fcx,lm['necky']+11),1,hx('DCE3EE'))                                    # silver embroidery V
    L(c,(fcx,lm['necky']+11),(fcx+9,lm['necky']+1),1,hx('DCE3EE'))
    for dx,dy in [(-6,4),(6,4),(0,9)]: c.circle(fcx+dx,lm['necky']+dy,1,hx('DCE3EE'))
    by = lm['shouldery']+17                                                                            # belt + buckle
    R(c,fcx-11,by,22,5,hx('8A5A34')); R(c,fcx-3,by,6,5,hx('D9A441'))
    frill = [(fcx-13+i*3, by+5+(5 if i%2 else 0)) for i in range(10)] + [(fcx+13,by+11),(fcx-13,by+11)]  # white frilled hem
    P(c,frill,hx('F8F6F0'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # black sword, point down
    L(c,(pcx-2,pcy+3),(pcx+1,pcy-6),2,hx('5D3A1C'))
    L(c,(pcx-4,pcy-6),(pcx+6,pcy-8),2,hx('D9A441'))
    P(c,[(pcx-2,pcy-6),(pcx+2,pcy-7),(pcx+14,pcy+26),(pcx+8,pcy+31)],hx('14161C'))
    c.thin_line((pcx+1,pcy-5),(pcx+11,pcy+25),hx('8A93A5'))
    finish(c)
    for ex in (lm['ex1'],lm['ex2']):                                                                   # blue-grey eyes
        E(c,ex,lm['ey']+1,3,3,hx('5E8FB8')); c.circle(ex,lm['ey']+1,1,EDGE)
    return c

# ---------- The Grammar Enforcer (Quin base, legally distinct, Editing) ----------
def grammar():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('1A1410'),hx('3F4A3A'),hx('2E362D'),hx('101010'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx0 = lm['face'][0]
    P(c,[(fcx-19,fy0+1),(fcx+19,fy0+1),(fcx+17,fy0-9),(fcx,fy0-13),(fcx-17,fy0-9)],hx('2E362D'))       # peaked cap
    E(c,fcx,fy0+2,19,4,hx('1E2620')); c.circle(fcx,fy0-4,3,hx('D9A441'))
    R(c,fx0-11,lm['shouldery']+3,10,6,hx('C1272D'))                                                    # red armband (proof-caret, no insignia)
    c.thin_line((fx0-9,lm['shouldery']+7),(fx0-6,lm['shouldery']+4),hx('FFFFFF')); c.thin_line((fx0-6,lm['shouldery']+4),(fx0-3,lm['shouldery']+7),hx('FFFFFF'))
    L(c,(fcx-7,lm['necky']+17),(fcx,lm['necky']+10),2,hx('C1272D'))                                   # big red proof-caret insignia
    L(c,(fcx,lm['necky']+10),(fcx+7,lm['necky']+17),2,hx('C1272D'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # red-pen "weapon"
    L(c,(pcx-6,pcy+5),(pcx+9,pcy-7),3,hx('C1272D'))
    P(c,[(pcx+9,pcy-7),(pcx+14,pcy-10),(pcx+11,pcy-4)],hx('D9A441'))
    lh = lm['lh']                                                                                      # pointer stick down
    L(c,lh,(lh[0]-3,lh[1]+16),2,hx('8A6A34'))
    finish(c)
    pass  # clean-shaven (moustache removed)
    L(c,(lm['ex1']-6,lm['ey']-7),(lm['ex1']+6,lm['ey']-6),2,hx('1A1410'))                              # stern brows
    L(c,(lm['ex2']+6,lm['ey']-7),(lm['ex2']-6,lm['ey']-6),2,hx('1A1410'))
    return c

# ---------- Grand Jacques Brel (Quin base, chansonnier, Poetry) ----------
def brel():
    px = recolor(QUIN,'quin',hx('F2D7C0'),hx('241A12'),hx('23262E'),hx('1A1C22'),hx('101014'),split_hair=True)
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; skin = hx('F2D7C0')
    P(c,[(fcx-5,lm['necky']),(fcx+5,lm['necky']),(fcx,lm['necky']+12)],hx('F8F4E8'))                  # shirt
    P(c,[(fcx-2,lm['necky']+2),(fcx+2,lm['necky']+2),(fcx+1,lm['necky']+13),(fcx-1,lm['necky']+13)],hx('14161C'))  # tie
    R(c,fcx-11,lm['necky']+9,5,3,hx('F8F4E8'))                                                        # pocket square
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # vintage chrome mic
    L(c,(pcx-2,pcy+11),(pcx+1,pcy-7),3,hx('3A3F4A'))
    E(c,pcx+1,pcy-13,5,8,hx('C9CED9'))
    for dy in (-16,-13,-10): c.thin_line((pcx-3,pcy+dy),(pcx+5,pcy+dy),hx('3A3F4A'))
    lh = lm['lh']                                                                                      # expressive raised palm
    pass  # raised palm removed: it floated off the hand landmark; the base hand reads better
    finish(c)
    L(c,(lm['ex1']-6,lm['ey']-8),(lm['ex1']+6,lm['ey']-10),2,hx('241A12'))                            # brows up, mid-verse
    L(c,(lm['ex2']+6,lm['ey']-8),(lm['ex2']-6,lm['ey']-10),2,hx('241A12'))
    return c

# ---------- Light Kagami (Quin base, writing-is-weapon riff, Prose) ----------
def light():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('A87B4F'),hx('C8A87A'),hx('6B5638'),hx('2A2018'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']
    P(c,[(fcx-5,lm['necky']),(fcx+5,lm['necky']),(fcx,lm['necky']+12)],hx('FFFFFF'))                  # shirt
    P(c,[(fcx-2,lm['necky']+2),(fcx+2,lm['necky']+2),(fcx+1,lm['necky']+13),(fcx-1,lm['necky']+13)],hx('7A2E35'))
    lh = lm['lh']                                                                                      # the black notebook
    P(c,[(lh[0]-6,lh[1]-4),(lh[0]+11,lh[1]-2),(lh[0]+9,lh[1]+16),(lh[0]-8,lh[1]+14)],hx('14161C'))
    c.thin_line((lh[0]-3,lh[1]+2),(lh[0]+7,lh[1]+3),hx('E8E4D8')); c.thin_line((lh[0]-3,lh[1]+6),(lh[0]+5,lh[1]+7),hx('E8E4D8'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # an apple, because of course
    c.circle(pcx,pcy-3,5,hx('D93A2E'))
    L(c,(pcx,pcy-8),(pcx+2,pcy-11),1,hx('5D3A1C')); E(c,pcx+4,pcy-11,3,2,hx('3F7A34'))
    finish(c)
    fy1 = lm['face'][3]                                                                                # quietly smug smile
    c.path([(fcx-4,fy1-6),(fcx,fy1-4),(fcx+5,fy1-7)],1,hx('2A2018'))
    return c

# ---------- Chekhov's Gunslinger (Quin base, Editing) ----------
def chekhov():
    px = recolor(QUIN,'quin',hx('E8B98A'),hx('4A3220'),hx('6B4A2F'),hx('3A2A1C'),hx('241609'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]
    E(c,fcx,fy0+1,22,5,hx('5D3A1C'))                                                                   # cowboy hat
    P(c,[(fcx-11,fy0+1),(fcx-9,fy0-10),(fcx+9,fy0-10),(fcx+11,fy0+1)],hx('6B4A2F'))
    c.thin_line((fcx-10,fy0-3),(fcx+10,fy0-3),hx('A62B2B'))
    P(c,[(fcx-6,lm['necky']),(fcx+6,lm['necky']),(fcx,lm['necky']+9)],hx('A62B2B'))                    # bandana
    for i in range(6):                                                                                 # bandolier of plot points
        t=i/5; c.circle(fcx-10+20*t, lm['necky']+5+16*t, 2, hx('D9A441'))
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # revolver (it WILL be fired)
    P(c,[(pcx-6,pcy+7),(pcx-2,pcy-6),(pcx+9,pcy-8),(pcx+10,pcy-4),(pcx+1,pcy-2)],hx('3A3F4A'))
    P(c,[(pcx-6,pcy+7),(pcx-3,pcy+1),(pcx+1,pcy+3),(pcx-2,pcy+9)],hx('5D3A1C'))
    c.circle(pcx+1,pcy-3,2,hx('C9CED9'))
    return finish(c)

# ---------- Miss Guillotine (Selphie base, blonde/red-bow look, Editing) ----------
def guillotine():
    px = recolor(SEL,'sel',hx('FDFBE8'),hx('E8C65E'),hx('EFA8BE'),flame_t=hx('8A6A34'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    P(c,[(fx0-6,fy0+8),(fx0,fy0+10),(fx0+1,82),(fx0-7,82)],hx('D9B44A'))                              # long blonde front locks
    P(c,[(fx1+6,fy0+8),(fx1,fy0+10),(fx1-1,82),(fx1+7,82)],hx('D9B44A'))
    R(c,fcx-7,lm['necky']-2,14,5,hx('C1272D'))                                                         # red choker
    c.circle(fcx,lm['necky']+1,2,hx('F6D365'))
    P(c,[(fcx-9,lm['necky']+9),(fcx+9,lm['necky']+9),(fcx+11,lm['necky']+25),(fcx-11,lm['necky']+25)],hx('FFF6F8'))  # white apron front
    c.thin_line((fcx-11,lm['necky']+20),(fcx+11,lm['necky']+20),hx('E3BFCB')); c.thin_line((fcx,lm['necky']+9),(fcx,lm['necky']+25),hx('E3BFCB'))
    by = lm['necky']+11                                                                                # BIG red chest bow
    P(c,[(fcx,by),(fcx-13,by-6),(fcx-14,by+5),(fcx,by+2)],hx('D93A2E'))
    P(c,[(fcx,by),(fcx+13,by-6),(fcx+14,by+5),(fcx,by+2)],hx('D93A2E'))
    P(c,[(fcx-3,by+3),(fcx+1,by+3),(fcx-2,by+13),(fcx-7,by+10)],hx('C1272D'))
    P(c,[(fcx+3,by+3),(fcx+7,by+10),(fcx+2,by+13),(fcx-1,by+3)],hx('C1272D'))
    c.circle(fcx,by,3,hx('A61E28'))
    hb = (fcx-9,fy0-4)                                                                                 # head bow
    P(c,[(hb[0],hb[1]),(hb[0]-9,hb[1]-5),(hb[0]-10,hb[1]+4),(hb[0],hb[1]+1)],hx('D93A2E'))
    P(c,[(hb[0],hb[1]),(hb[0]+9,hb[1]-5),(hb[0]+10,hb[1]+4),(hb[0],hb[1]+1)],hx('D93A2E'))
    c.circle(hb[0],hb[1],2,hx('A61E28'))
    sb = (fx1+5,fy0+15)                                                                                # side bow in the hair
    P(c,[(sb[0],sb[1]),(sb[0]-7,sb[1]-4),(sb[0]-8,sb[1]+3),(sb[0],sb[1]+1)],hx('D93A2E'))
    P(c,[(sb[0],sb[1]),(sb[0]+7,sb[1]-4),(sb[0]+8,sb[1]+3),(sb[0],sb[1]+1)],hx('D93A2E'))
    c.circle(sb[0],sb[1],2,hx('A61E28'))
    R(c,fcx-15,83,30,5,hx('C1272D'))                                                                   # red hem band
    c.circle(lm['lh'][0],lm['lh'][1],3,hx('D93A2E')); c.circle(lm['rh'][0],lm['rh'][1],3,hx('D93A2E'))  # wrist ribbons
    x0,y0,x1,y1 = lm['prop']                                                                           # tabletop guillotine, kept at her hand
    P(c,[(x0-3,y0-6),(x0+1,y0-6),(x0+1,y1+4),(x0-3,y1+4)],hx('8A6A34'))
    P(c,[(x1-1,y0-6),(x1+3,y0-6),(x1+3,y1+4),(x1-1,y1+4)],hx('8A6A34'))
    R(c,x0-3,y0-6,(x1-x0)+6,4,hx('8A6A34'))
    P(c,[(x0-2,y0-2),(x1+3,y0-2),(x1+3,y0+3),(x0-2,y0+8)],hx('C9CED9'))
    c.thin_line(((x0+x1)//2,y0-6),((x0+x1)//2,y0+1),hx('3A3F4A'))
    finish(c)
    for ex in (lm['ex1'],lm['ex2']):                                                                   # serene closed eyes
        E(c,ex,lm['ey'],5,4,hx('FDFBE8'))
        pts=[(ex-4,lm['ey']-1),(ex-2,lm['ey']+1),(ex,lm['ey']+2),(ex+2,lm['ey']+1),(ex+4,lm['ey']-1)]
        for i in range(4): L(c,pts[i],pts[i+1],1,hx('2A1C14'))
    return c

# ---------- The Continuity Inspector (Quin base, Editing) ----------
def inspector():
    px = recolor(QUIN,'quin',hx('FDFBE8'),hx('2A2018'),hx('4A4238'),hx('33302A'),hx('14100C'))
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]
    E(c,fcx,fy0-6,14,9,hx('5A5248'))                                                                   # fedora crown
    E(c,fcx,fy0+1,21,4,hx('4A4238'))                                                                   # fedora brim
    c.circle(fcx-9,lm['necky']+13,4,hx('D9A441')); c.circle(fcx-9,lm['necky']+13,2,hx('F8F4E8'))      # badge
    pcx,pcy = lm['pcx'], lm['pcy']                                                                     # clipboard over the bottle
    P(c,[(pcx-7,pcy-12),(pcx+7,pcy-10),(pcx+6,pcy+12),(pcx-8,pcy+10)],hx('8A6A34'))
    P(c,[(pcx-5,pcy-9),(pcx+5,pcy-8),(pcx+4,pcy+9),(pcx-6,pcy+8)],hx('F8F4E8'))
    R(c,pcx-3,pcy-13,6,4,hx('43536A'))
    for dy in (-4,0,4): c.thin_line((pcx-4,pcy+dy),(pcx+3,pcy+dy+1),hx('5A6478'))
    lh = lm['lh']                                                                                      # pencil down
    L(c,lh,(lh[0]-3,lh[1]+12),2,hx('E8CF5E'))
    finish(c)
    L(c,(lm['ex1']-6,lm['ey']-7),(lm['ex1']+6,lm['ey']-6),2,hx('2A2018'))                              # inspector's squint
    L(c,(lm['ex2']+6,lm['ey']-7),(lm['ex2']-6,lm['ey']-6),2,hx('2A2018'))
    return c


# ---------- Lord Vlad (Quin base, split black/white dandy, Poetry) ----------
def lordvlad():
    px = recolor(QUIN,'quin',hx('FFFFFF'),hx('C9CED9'),hx('F4F4F4'),hx('EDEDED'),hx('E8E8E8'),split_hair=True)
    c = ctx_from(px); lm = QL; fcx = lm['fcx']; fy0 = lm['face'][1]; fy1 = lm['face'][3]; fx0 = lm['face'][0]; fx1 = lm['face'][2]
    for yy in range(100):  # split suit: everything light on the right half turns black below the chin
        for xx in range(fcx,100):
            r,g,b,a = c.px[yy][xx]
            if a == 0: continue
            in_suit = yy >= lm['shouldery']-2
            in_hair_side = yy < fy1+4 and (xx < fx0 or xx > fx1)
            if (in_suit or in_hair_side) and lum((r,g,b)) > 110:
                c.px[yy][xx] = (20,22,28,255)
    R(c,fcx-5,fy1-7,10,5,hx('F8F8F8'))                                                                       # blank mask mouth area
    for yy in range(max(0,fy0-4), min(100,fy1+4)):  # right half of the head: solid black
        for xx in range(fcx,100):
            if c.px[yy][xx][3] > 0: c.px[yy][xx] = (16,18,24,255)
    for i,yy in enumerate(range(fy0+1, fy1, 3)):     # white dissolve teeth along the seam
        wx = fcx + [0,2,1,3,1][i%5]
        for dx in range(3):
            if c.px[yy][wx+dx][3] > 0: c.px[yy][wx+dx] = (248,248,248,255)
    P(c,[(fx0+3,fy0+5),(fcx+3,fy0+3),(fcx+4,fy1-3),(fx0+5,fy1-1)],hx('FFFFFF'))  # blank mask plate
    L(c,(fx0+3,fy0+5),(fx0+5,fy1-1),1,hx('14161C'))
    L(c,(fx0+5,fy1-1),(fcx+4,fy1-3),1,hx('14161C'))
    L(c,(fx0+3,fy0+5),(fcx+3,fy0+3),1,hx('14161C'))
    for (tx,ty) in [(fcx+5,fy0+10),(fcx+6,fy0+18),(fcx+5,fy0+26)]:  # white teeth into the black side
        R(c,tx,ty,2,2,hx('F8F8F8'))
    E(c,fx0-3,lm['ey']-2,5,6,hx('F8F8F8'))                                                              # raised hand beside the mask
    c.circle(fx0-1,lm['ey']-9,4,hx('F8F8F8'))                                                            # OK-loop finger circle
    for yy2 in range(lm['ey']-11, lm['ey']-6):                                                           # punch the loop hole
        for xx2 in range(fx0-3, fx0+3):
            if (xx2-(fx0-1))**2 + (yy2-(lm['ey']-8))**2 <= 4: c.px[yy2][xx2] = (0,0,0,0)
    c.circle(fx0+2,lm['ey']-6,2,hx('2E6BD9'))                                                            # blue gem in the fingers
    pcx,pcy = lm['pcx'], lm['pcy']                                                                       # black glove, open hand
    E(c,pcx,pcy,5,4,hx('14161C'))
    for a,b in [((pcx+3,pcy-3),(pcx+9,pcy-11)),((pcx+5,pcy-1),(pcx+13,pcy-7)),((pcx+5,pcy+2),(pcx+13,pcy+1))]:
        L(c,a,b,1,hx('14161C'))
    P(c,[(fcx-2,lm['necky']+2),(fcx+2,lm['necky']+2),(fcx+1,lm['necky']+14),(fcx-3,lm['necky']+12)],hx('14161C'))  # tie
    c.thin_line((fcx-4,lm['necky']+1),(fcx-8,lm['necky']+12),hx('3A3F4A'))                              # lapel line on the white side
    for dy in (10,17): c.circle(fcx-3,lm['necky']+dy,1,hx('14161C'))                                    # buttons
    R(c,fcx-11,fy0-16,11,16,hx('F2F2F2'))                                                                # top hat: white half
    R(c,fcx,fy0-16,11,16,hx('14161C'))                                                                   # top hat: black half
    R(c,fcx-11,fy0-4,22,3,hx('8A93A5'))                                                                  # hat band
    E(c,fcx,fy0+1,21,5,hx('F2F2F2'))                                                                     # brim, white...
    pts=[(fcx,fy0-4)]+[(fcx+21*math.cos(-1.5708+t/8*3.1416), fy0+1+5*math.sin(-1.5708+t/8*3.1416)) for t in range(9)]+[(fcx,fy0+6)]
    P(c,pts,hx('14161C'))                                                                               # ...black right half
    finish(c)
    R(c,lm['ex1']-2,lm['ey']-2,4,4,hx('0A0A0E'))                                                         # single square eye in the mask
    return c

HEROES_DRAW = {
 'slam-poet': slam_v3,
 'glados': glados, 'rose-lightseer': rose, 'albus': albus,
 'grammar-enforcer': grammar, 'brel': brel, 'light-kagami': light,
 'chekhov': chekhov, 'madame-guillotine': guillotine, 'continuity-inspector': inspector,
 'lord-vlad': lordvlad,
}
ACCENTS = {
 'glados': (hx('FFB347'), 31), 'rose-lightseer': (hx('FFD75E'), 32),
 'albus': (hx('FFCF5E'), 34),
 'grammar-enforcer': (hx('FF5A4E'), 35), 'brel': (hx('C9CED9'), 41),
 'light-kagami': (hx('8A93A5'), 37), 'chekhov': (hx('E8C66F'), 38),
 'madame-guillotine': (hx('C1272D'), 39), 'continuity-inspector': (hx('D9A441'), 40),
 'lord-vlad': (hx('8A93A5'), 42),
}
os.makedirs('img/heroes', exist_ok=True)
for hid, fn in HEROES_DRAW.items():
    ctx = fn(); write_png(f'img/heroes/{hid}.png', ctx.px)
    if hid in ACCENTS:
        accent, seed = ACCENTS[hid]
        os.makedirs(f'img/set/{hid}', exist_ok=True)
        for i in range(10):
            mc = Ctx(100,9); rnd = random.Random(seed*100+i)
            for k in range(3):
                cx = rnd.uniform(10,90); cy = rnd.uniform(2,7); Rr = rnd.uniform(2.5,4.5)
                mc.poly(star_pts(cx,cy,Rr,Rr*0.35,i*0.35), accent)
                mc.circle(cx,cy,1, hx('FFFFFF'))
            write_png(f'img/set/{hid}/{i}.png', mc.px, 100, 9)
    print('drew hero', hid)
