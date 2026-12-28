import math
src = open('tools/art/draw10.py').read()
cut = src.index("# ---------- Emily Dickinson")
ns = {'__name__': 'drawinfra'}
exec(src[:cut], ns)
globals().update({k: ns[k] for k in ['SEL','SL','hx','recolor','ctx_from','P','L','E','R','finish','EDGE','write_png','ramp','SEL_HAIR']})

def rose3():
    # Template: Selphie base (same as all other heroes). Adapted traits only:
    # blonde hair, short bob (clear long hair below chin), yellow headband,
    # orange tunic + red collar from the references.
    px = recolor(SEL, 'sel', hx('FDFBE8'), hx('F2D488'), hx('E97B1E'), flame_t=hx('3A3F4A'))
    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]; fy1 = lm['face'][3]
    fx0 = lm['face'][0]; fx1 = lm['face'][2]
    hair_cols = {ramp(hx(h), hx('9FBBD1'), hx('F2D488')) for h in SEL_HAIR}
    for y in range(fy1 + 3, 100):
        for x in range(100):
            if c.px[y][x][:3] in hair_cols:
                c.clear(x, y)
    # red scarf tight around the neck
    P(c, [(fcx-7, fy1+2), (fcx+7, fy1+2), (fcx+9, lm['necky']+5), (fcx-9, lm['necky']+5)], hx('C1272D'))
    # short bob front locks ending at the chin
    P(c, [(fx0-5, fy0+10), (fx0, fy0+12), (fx0+1, fy1+3), (fx0-4, fy1+4)], hx('EBC978'))
    P(c, [(fx1+5, fy0+10), (fx1, fy0+12), (fx1-1, fy1+3), (fx1+4, fy1+4)], hx('EBC978'))
    # thin deep-gold headband sitting on the front hairline, inside the hair silhouette
    P(c, [(fx0+2, fy0-2), (fx0+8, fy0-7), (fcx, fy0-9), (fx1-8, fy0-7), (fx1-2, fy0-2),
          (fx1-5, fy0), (fcx, fy0-4), (fx0+5, fy0)], hx('E89B0C'))
    scx, scy = fcx, lm['necky'] + 11
    c.circle(scx, scy, 6, hx('FFD23E'))
    for t in range(8):
        a = t / 8 * 6.283
        c.thin_line((scx + 7*math.cos(a), scy + 7*math.sin(a)), (scx + 11*math.cos(a), scy + 11*math.sin(a)), hx('FFD23E'))
    # sleeves reconnecting the hands to the dress (hair clearing exposed the gap)
    P(c, [(fx0+1, lm['necky']+7), (fx0-5, lm['necky']+13), (fx0-3, lm['necky']+19), (fx0+4, lm['necky']+15)], hx('E97B1E'))
    P(c, [(fx1-1, lm['necky']+7), (fx1+5, lm['necky']+13), (fx1+3, lm['necky']+19), (fx1-4, lm['necky']+15)], hx('E97B1E'))
    pcx, pcy = lm['pcx'], lm['pcy']
    L(c, (pcx-12, pcy-14), (pcx+6, pcy+10), 1, hx('8A93A5')); L(c, (pcx+10, pcy-12), (pcx-6, pcy+8), 1, hx('8A93A5'))
    lh = lm['lh']
    c.circle(lh[0]-2, lh[1]+2, 5, hx('9A4A6A'))
    c.thin_line((lh[0]-6, lh[1]), (lh[0]+2, lh[1]+4), hx('6E334C')); c.thin_line((lh[0]-4, lh[1]+5), (lh[0]+3, lh[1]+1), hx('6E334C'))
    return finish(c)

ctx = rose3()
write_png('img/heroes/rose-lightseer.png', ctx.px)
print('drew rose v5')
