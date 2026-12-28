import math, re
src = open('tools/art/draw10.py').read()
cut = src.index("# ---------- Emily Dickinson")
ns = {'__name__': 'drawinfra'}
exec(src[:cut], ns)
a = src.index("def guillotine():")
m = re.search(r"\ndef [a-z_]+\(", src[a+10:])
code = src[a:a+10+m.start()+1]
# remove head bow + side bow blocks
old_head = """    hb = (fcx-9,fy0-4)                                                                                 # head bow
    P(c,[(hb[0],hb[1]),(hb[0]-9,hb[1]-5),(hb[0]-10,hb[1]+4),(hb[0],hb[1]+1)],hx('D93A2E'))
    P(c,[(hb[0],hb[1]),(hb[0]+9,hb[1]-5),(hb[0]+10,hb[1]+4),(hb[0],hb[1]+1)],hx('D93A2E'))
    c.circle(hb[0],hb[1],2,hx('A61E28'))
    sb = (fx1+5,fy0+15)                                                                                # side bow in the hair
    P(c,[(sb[0],sb[1]),(sb[0]-7,sb[1]-4),(sb[0]-8,sb[1]+3),(sb[0],sb[1]+1)],hx('D93A2E'))
    P(c,[(sb[0],sb[1]),(sb[0]+7,sb[1]-4),(sb[0]+8,sb[1]+3),(sb[0],sb[1]+1)],hx('D93A2E'))
    c.circle(sb[0],sb[1],2,hx('A61E28'))
"""
assert code.count(old_head) == 1, 'bow blocks not found verbatim'
code = code.replace(old_head, "")
# insert the single big back ribbon (left side only), tucked behind the hair edge,
# drawn before the front locks so the hair overlaps its inner tips
anchor = "    c = ctx_from(px); lm = SL; fcx = lm['fcx']; fy0 = lm['face'][1]; fx0 = lm['face'][0]; fx1 = lm['face'][2]\n"
ribbon = anchor + """    rb = (fx0-9, fy0+5)                                                                               # ONE big ribbon, back of the hair, left side only
    P(c,[(rb[0],rb[1]),(rb[0]-12,rb[1]-10),(rb[0]-16,rb[1]-2),(rb[0]-5,rb[1]+3)],hx('D93A2E'))     # upper loop
    P(c,[(rb[0],rb[1]),(rb[0]-13,rb[1]+4),(rb[0]-16,rb[1]+12),(rb[0]-5,rb[1]+7)],hx('D93A2E'))     # lower loop
    P(c,[(rb[0]-3,rb[1]+5),(rb[0]-11,rb[1]+15),(rb[0]-7,rb[1]+17),(rb[0]-2,rb[1]+9)],hx('C1272D')) # tail
    c.circle(rb[0],rb[1],2,hx('A61E28'))
"""
assert code.count(anchor) == 1
code = code.replace(anchor, ribbon)
code = code.replace("def guillotine():", "def guillotine8():")
# v7: hair as short as the model -> remove the added front locks entirely
lines = code.split('\n')
locks = [ln for ln in lines if ',82)' in ln and "hx('D9B44A')" in ln]
assert len(locks) == 2, locks
code = '\n'.join(ln for ln in lines if ln not in locks)
# open eyes, grey pupils (from v6) replacing the serene closed eyes
lines = code.split('\n')
idx = next(i for i, ln in enumerate(lines) if 'serene closed eyes' in ln)
neweyes = [
    "    for ex in (42, 59):  # open eyes, grey pupils",
    "        E(c, ex, 45, 7, 5, hx('F3EFE0'))",
    "        E(c, ex, 45, 4, 3, EDGE)",
    "        E(c, ex, 45, 3, 2, hx('FFFFFF'))",
    "        c.circle(ex, 45, 2, hx('8A93A5'))",
    "        c.circle(ex, 45, 1, hx('20242A'))",
    "        c.circle(ex-1, 44, 1, hx('FFFFFF'))",
    "        c.thin_line((ex-4, 42), (ex+4, 42), EDGE)",
]
lines = lines[:idx] + neweyes + lines[idx+4:]
code = '\n'.join(lines)
code = '\n'.join(ln for ln in code.split('\n') if 'wrist ribbons' not in ln)
exec(code, ns)
ctx = ns['guillotine8']()
ns['write_png']('img/heroes/madame-guillotine.png', ctx.px)
print('drew guillotine v8')
