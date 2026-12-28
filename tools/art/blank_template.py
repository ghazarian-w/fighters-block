from PIL import Image
from collections import deque
im = Image.open('img/preview/av2.png').convert('RGBA')
def hx(h): return tuple(int(h[i:i+2],16) for i in (0,2,4))
SKIN_H=['FDFBE8','FFDAC8','EBB7A3','F0B17B','AD857C','DAAC83']
HAIR_H=['CC864B','A85F46','E8C66F','F3DA9B']
OUT_H=['78353D','7A5C64','471968','3B256F']
OUT2_H=['AB8BA1','806F81','45557B']
SHOE_H=['2A2A2A','222126','4A484E','030303']
def cat(rgb):
    if rgb in [hx(h) for h in SKIN_H]: return 'skin'
    if rgb in [hx(h) for h in HAIR_H]: return 'hair'
    if rgb in [hx(h) for h in OUT_H]: return 'out'
    if rgb in [hx(h) for h in OUT2_H]: return 'out2'
    if rgb in [hx(h) for h in SHOE_H]: return 'shoe'
    return 'other'
MAIN={'skin':hx('FDFBE8'),'hair':hx('CC864B'),'out':hx('78353D'),'out2':hx('AB8BA1'),'shoe':hx('2A2A2A'),'other':hx('FDFBE8')}
def lum(c): return 0.299*c[0]+0.587*c[1]+0.114*c[2]
def shade(rgb, main, lo, hi):
    s=lum(rgb)/max(1.0,lum(main)); f=lo+(hi-lo)*(s**0.65)
    t=hx('FDFBE8')
    return tuple(max(0,min(255,int(round(t[k]*f)))) for k in range(3))+(255,)
LIGHT=(253,251,232,255); EDGE=(30,22,18,255)
# ---- masks ----
body=set()
for y in range(62,95):
    for x in range(100):
        if im.getpixel((x,y))[3]==0: continue
        if x>=73: continue
        if x<=33 and y>=70: continue
        body.add((x,y))
anchors=[(19,5),(20,8),(21,11),(22,13),(23,15),(24,16),(25,17),(26,18),(28,19),(32,19.5),(36,20),(40,20),(44,20),(48,19.5),(50,19),(52,18),(54,16.5),(56,14),(57,11.5),(58,9),(59,8),(60,7.5),(61,7.5),(62,9),(63,11),(64,13),(65,14),(66,14.5)]
def hw_at(y):
    for i in range(len(anchors)-1):
        (y0,h0),(y1,h1)=anchors[i],anchors[i+1]
        if y0<=y<=y1: return h0+(h1-h0)*(y-y0)/(y1-y0)
    return anchors[-1][1]
ear={43:1,44:2,45:2,46:2,47:2,48:2,49:1}
head=set()
for y in range(19,67):
    hw=hw_at(y)+(ear.get(y,0) if y<=61 else 0)
    cx=51 if y<=60 else 50
    for x in range(int(round(cx-hw)), int(round(cx+hw))+1):
        head.add((x,y))
mask=body|head
seen=set(); keep=set()
for s in list(mask):
    if s in seen: continue
    q=deque([s]); seen.add(s); comp=[]
    while q:
        x,y=q.popleft(); comp.append((x,y))
        for nb in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
            if nb in mask and nb not in seen:
                seen.add(nb); q.append(nb)
    if len(comp)>=80: keep.update(comp)
mask=keep
def boundary(x,y):
    return any((x+dx,y+dy) not in mask for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)))
Bset={(x,y) for (x,y) in mask if boundary(x,y)}
contour={(x,y) for (x,y) in mask if (x,y) not in Bset and any((x+dx,y+dy) in Bset for dx in (-1,0,1) for dy in (-1,0,1))}
out=Image.new('RGBA',(100,100),(0,0,0,0))
for (x,y) in mask:
    op=im.getpixel((x,y)); rgb=op[:3]; c=cat(rgb) if op[3]>0 else 'none'
    if y<=61:  # head zone
        if c=='skin':
            out.putpixel((x,y), LIGHT)
        elif c in ('hair','out2'):
            out.putpixel((x,y), shade(rgb, MAIN[c], 0.92, 1.0))
        else:
            out.putpixel((x,y), LIGHT)
    else:      # body zone
        if (x,y) in body:
            if c=='skin':
                if y>=85 or (y>=68 and (x<38 or x>60)):
                    out.putpixel((x,y),(rgb[0],rgb[1],rgb[2],255))
                else:
                    out.putpixel((x,y), shade(rgb, MAIN['skin'], 0.62, 1.0))
            elif c in ('out','out2','shoe'):
                if y<=68 and c in ('out','out2'):
                    out.putpixel((x,y), LIGHT)  # bare neck/upper chest, no scarf ring
                else:
                    out.putpixel((x,y), shade(rgb, MAIN[c], 0.62, 1.0))
            elif c=='hair':
                out.putpixel((x,y), shade(rgb, MAIN[c], 0.62, 1.0))
            else:  # other: interior lines
                if x<38 or x>60:
                    out.putpixel((x,y), EDGE)
                else:
                    out.putpixel((x,y), LIGHT)
        else:
            out.putpixel((x,y), LIGHT)  # profile-only neck/shoulder filler
# silhouette outline
for (x,y) in mask:
    if boundary(x,y): out.putpixel((x,y), EDGE)
# ---- neutral template face (common landmark positions) ----
def ellipse(cx,cy,rx,ry,col):
    for yy in range(int(cy-ry),int(cy+ry)+1):
        dy=(yy-cy)/ry if ry else 0
        if abs(dy)>1: continue
        dx=rx*math.sqrt(max(0.0,1-dy*dy))
        for xx in range(int(cx-dx),int(cx+dx)+1):
            if (xx,yy) in mask: out.putpixel((xx,yy),col)
import math
for ex in (42,60):
    ey=45
    ellipse(ex,ey,4,3,EDGE)
    ellipse(ex,ey,3,2,(255,255,255,255))
    ellipse(ex,ey+1,2,2,(139,94,62,255))
    ellipse(ex,ey+1,1,1,(25,18,14,255))
    out.putpixel((ex-1,ey,),(255,255,255,255)) if False else out.putpixel((ex-1,ey,),(255,255,255,255))
    # brow
    bx0,bx1=(ex-5,ex+5); by=ey-5
    for xx in range(bx0,bx1+1):
        yy=by+ (1 if abs(xx-ex)>=4 else 0)
        if (xx,yy) in mask: out.putpixel((xx,yy),(60,42,30,255))
# nose + mouth
if (51,50) in mask: out.putpixel((51,50),(214,190,160,255))
for xx in range(49,54):
    if (xx,55) in mask: out.putpixel((xx,55),(120,80,66,255))
if (51,56) in mask: out.putpixel((51,56),(120,80,66,255))
# ground shadow from original
for y in range(95,100):
    for x in range(100):
        p=im.getpixel((x,y))
        if p[3]>0: out.putpixel((x,y),(p[0],p[1],p[2],255))
out.save('blank-hero-template.png')
print('drew blank-hero-template.png')
