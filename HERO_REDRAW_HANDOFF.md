# Handoff: redrawing the ten new heroes (Fighter's Block)

If you are picking this up cold: the user rejected two rounds of free-drawn
"new hero" sprites and asked for one more attempt matching the **original**
heroes. This file records what the originals' blueprint is, what was tried,
and the method that finally matched it — so you don't repeat the failures.

## The job

Redraw these ten heroes in `img/heroes/<id>.png` (100×100), registered in
`js/data.js` (`HEROES`), with sparkle strips in `img/set/<id>/0.png … 9.png`
(100×9, already generated — leave them alone):

- Prose (words): `captain-outline`, `ghostwriter`, `mary-sue`
- Poetry (lines): `emily-dickinson`, `bard`, `slam-poet`, `sappho`, `meter-maid`
- Editing (diff): `professor-strunk`, `beta`

All ten are `unlock: null` (available immediately) and inherit their track
mode via `heroMode()`. **Do not change names, ids, modes, descriptions or
registration** — only the portrait PNGs. Original heroes (Red, Quin, Karen,
Selphie) must stay pixel-identical.

## What the user complained about (verbatim defects to avoid)

1. First attempt: square toy-block bodies, stick arms sticking straight out
   sideways, dot/almond eyes — "not following the blueprint of the first few
   heroes".
2. Second attempt (free-drawn with an oval-head template): closer, but still
   rejected — hair read as straight curtains, faces too long/narrow, torsos
   were flat trapezoids, arms hid behind hair/dresses.

## The original heroes' blueprint (study these files first)

- Previews: `img/preview/av1.png` (Red), `av2.png` (Quin), `av4.png` (Selphie);
  Karen: first frame of `img/set/karen.gif`.
- Round/oval faces with **droopy half-lidded eyes** (heavy upper lash line,
  iris half-visible), tiny mouths, hair as voluminous masses with jagged/
  scalloped hems — never rectangular curtains.
- Short necks, narrow torsos, **sleeved arms hanging to visible hands**,
  real legs and shoes. Props are held low at the sides.
- Pixel shading with a tight palette (each sprite ≈ 20–35 colours), brown
  outline `#483A31`, main skin `#FDFBE8` with shades `#FFDAC8`/`#EBB7A3`.

## Method that worked (use this — do not free-draw)

Build each new hero **on top of an original sprite**: load the base PNG's
raw RGBA (`convert <file> -depth 8 rgba:-`), remap its palette by colour
category preserving shading luminance ratios, erase/replace a few regions,
then draw accessories with simple polygon/line/ellipse primitives and
re-outline. This guarantees identical proportions, faces, limbs and style.

Bases: Quin (`av2.png`) for bard / slam-poet / meter-maid / captain-outline /
professor-strunk; Selphie (`av4.png`) for emily-dickinson / sappho /
ghostwriter / mary-sue / beta.

Palette categories (source hex → target via `target * (lum(old)/lum(main))^0.65`):

- Quin skin: `FDFBE8 FFDAC8 EBB7A3 F0B17B AD857C DAAC83` (main `FDFBE8`)
- Quin hair: `CC864B A85F46 E8C66F F3DA9B` (main `CC864B`)
- Quin outfit: `78353D 7A5C64 471968 3B256F` (main `78353D`);
  shorts/outfit2: `AB8BA1 806F81`; shoes: `2A2A2A 222126 4A484E 030303`;
  ink-bottle blues `1033E4 383A73` → flat dark grey (props cover them)
- Selphie skin: `FDFBE8 FFDAC8 EBB7A3 997D60 63482E` (main `FDFBE8`)
- Selphie hair: `9FBBD1 688FA8 CEE1F0` (main `9FBBD1`)
- Selphie outfit: `0389FF 0079E3 36457A 0874C7 0061F2 007FE0 0071D4` (main `0389FF`)
- Selphie flame prop: `E8000C FF9421 FF5900 8A060C` → per-hero cover colour

Per-hero targets: Bard hair `#6A4632`, outfit `#7A2E35`, shorts `#4A3423`;
Slam skin `#8A5A3B`, hair `#1A1410`, outfit `#2E7D8C`, shorts `#2C3A5E`;
Meter Maid hair `#6A4632`, outfit `#26355E`, shorts `#1A2440`;
Captain hair `#4A3A28`, outfit `#2E5A74`, shorts `#2A3444`;
Strunk skin `#F2D7C0`, outfit `#333841`, shorts `#26262E`, hair grey `#B9B9BD`;
Emily hair `#5D3A26`, outfit `#F8F6F0`; Sappho hair `#241A14`, outfit `#F2E8D5`;
Ghost hair `#F4F7FA`, outfit `#F8FAFC`; Mary Sue hair `#E8B73A`, outfit `#FDF6E3`;
Beta skin `#E0AA76`, hair `#6A3D2B`, outfit `#D9A13B`.

Region fixes and landmarks (measure from the base, don't hardcode blindly):

- Quin ahoge curl: hair pixels with `y<14, 43≤x≤59` → transparent (exception: Albus keeps it \u2014 messy silver hair, per the manga cover). Palette colours are reused across regions: use a y<62 split remap when hair tips and shorts share a colour (Slam Poet, Brassens).
- Strunk baldness: hair pixels with `y<26, 38≤x≤62` → skin target, other hair → grey.
- Face bbox = skin-colour pixels with `8≤y<58`; eyes ≈ 30%/70% across,
  55% down; neck ≈ bbox bottom +4. Use for glasses, spectacles, ruff,
  bowtie, circlet, epaulettes.
- Quin ink-bottle bbox MUST be restricted to `x≥62, 42≤y<82` on colours
  `1033E4/383A73` (unrestricted catches blue eyes/shoes → giant misplaced
  props — this bug shipped once). Selphie flame bbox on the flame colours.
- Accessories that worked: Bard ruff ring + skull over bottle + quill;
  Slam backwards beret + mic + snap ticks + hoodie pocket/hem;
  Meter peaked cap + badge + tie + ticket pad + whistle chain;
  Captain 1px round glasses + epaulettes + chart scroll + ruler;
  Strunk square spectacles + bushy brows + bowtie + watch + ruler pointer
  + red pencil; Emily envelope + quill + em-dashes + centre parting;
  Sappho laurel leaves + purple sash + lyre + scroll;
  Ghost white palette + wavy hem over legs + manuscript + quill;
  Mary Sue circlet/gem (keep it high: face-top +5/6, not on the eyes) +
  torch + 3 sparkles; Beta bun + sticky notes + tee triangle + notebook +
  magnifier ring beside the face.

## Drawing plumbing

- A dependency-free Python PNG writer + `Ctx` primitive class (rect,
  ellipse, poly, line, outline, etc.) was used — recreate it if `/tmp` is
  gone: `write_png(path, px, w, h)` with zlib chunks, `Ctx.px` as rows of
  `(r,g,b,a)` tuples, `Ctx.outline(rgb)` recolours silhouette boundary.
  ImageMagick (`convert`, `montage`, `identify`) is available; PIL is not.
- Output only `img/heroes/<id>.png`; sparkle strips already match ids in
  `js/data.js` (`magicSet`). Don't regenerate or rename anything else.

## Verify before committing

1. `identify img/heroes/*.png` → all `100x100`.
2. Montage new heroes next to `av1/av2/av4` and eyeball: same head/body
   proportions, droopy eyes, arms and legs visible, props at the sides.
3. HTTP 200 on the preview server (`python3 serve.py 8001`, no-cache):
   spot-check a few `img/heroes/*.png`.
4. jsdom harness pattern from previous rounds (concatenate
   `js/text.js`+`js/data.js`+`js/store.js` with exports stripped + `js/app.js`
   with imports stripped, run in jsdom): grids show the heroes, Bard deals
   line damage, EXP/wins persist.
5. `node --input-type=module -e "import('./js/data.js')…"` sanity check.
6. Remove any `.view-tmp/` QA images, commit only the hero PNGs
   (plus this file if you change it), push to
   `arena/2decedba-fighters-block`.

## If the user still isn't satisfied

Refine accessories/positions on the same bases — do **not** go back to
free-drawing bodies/faces. The bases are the blueprint. Small, targeted
overlay fixes (prop placement, circlet height, hair target colour) are
the right granularity, verified one montage at a time.
