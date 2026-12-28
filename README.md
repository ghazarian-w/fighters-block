# Fighter's Block — revived

A gamified writing app: write to hurt the monster before it damages you to 0 HP.

This revival keeps the original concept, pixel art, themes and level formula,
and rebuilds everything else on a small, dependency-free codebase:
**vanilla HTML/CSS/JS, no framework, no build step, no backend.** All state
lives in one `localStorage` key in the writer's own browser — there are no
accounts and no user data anywhere else.

## Running it

Serve the folder with any static file server, e.g.:

```sh
python3 serve.py 8000
# then open http://localhost:8000
```

`serve.py` is a tiny no-cache static server, so edits show up on a plain
refresh while you work. (Plain `python3 -m http.server 8000` works too —
just hard-refresh, Ctrl+Shift+R, after changes.)

Opening `index.html` via `file://` mostly works, but ES modules require
http(s) in some browsers, so a local server (or GitHub Pages) is recommended.

## Hosting with Docker

The site is plain static files served by nginx — no build step:

```sh
docker build -t fighters-block .
docker run -d --name fighters-block -p 8080:80 fighters-block
```

Then open `http://<your-server>:8080`. To deploy updates, rebuild the image
and recreate the container; nginx sends `Cache-Control: no-cache` so browsers
always revalidate (hero art is replaced in place between deploys).

## Languages (EN / FR)

The setup screen's footer has a language button (bottom of the home page)
toggling the whole game between English and French; the choice persists in
settings (`lang`). `whatis.html` / `credits.html` have `-fr` counterparts,
linked from the footer in whichever language is active. UI strings,
descriptions and monster names are translated in both languages; hero
names stay the same.

## Layout

| File | What it is |
|---|---|
| `index.html` | Setup screen (3×3 hero/monster grids), fight screen, drawers |
| `css/main.css` | All styling; themes are CSS variables (`--paper/--ink/--page`) |
| `js/data.js` | **Content registry** — tracks, heroes, monsters, themes, options |
| `js/text.js` | Pure text logic: counters, syllables, haiku check, word diff, levels |
| `js/store.js` | Persistence: one `fightersblock.v1` key + legacy cookie/localStorage migration |
| `js/app.js` | Engine + UI: state machine, monster behaviours, panels |
| `img/`, `fonts/` | Original pixel art + self-hosted fonts (unchanged assets) |
| `img/monsters/` | New monster sprites drawn for the revival |
| `whatis.html`, `credits.html` | Info pages |

## Game modes (tracks)

- **Prose** (`words`) — the original fight: 1 word = 1 damage.
- **Poetry / lines** — damage per non-empty line. Syllable counter estimates
  every line and lets you type the true count (stored per line).
- **Haiku** — only complete 5-7-5 stanzas deal damage (1 hit per haiku),
  using your manual syllable overrides when present.
- **Editing** (`edit`) — damage = words added + words removed vs. the text
  as it was when the fight started. A live diff view colours additions
  green and deletions red. Import a `.txt`/`.md` (or paste from the clipboard
  on the setup screen) to set a new original.
- **Typing** (`type`) — retype a supplied text exactly (paste is disabled
  mid-fight; import a `.txt`/`.md` or clipboard text on the setup screen).
  Progress is the correct prefix, finishing a word heals +2 HP, and monsters
  key off your WPM pace instead of idle time. There is no instant loss for
  being slow: a win below the goal WPM pays EXP scaled to your actual
  average WPM. Punctuation variants (`’`/`'`, `“`/`"`, dashes, `…`/`...`)
  count as their straight equivalents.

Progress never goes backwards within a fight: deleting text can't heal the
monster. Typing heals you +1 HP (cap 100) while the fight is running and
unpaused (in Typing fights: +2 HP per finished word instead). Winning grants EXP per goal unit (words 1, lines 10, haikus 10,
word changes 1); in Editing fights monster intervals are doubled —
the text is cold, and editing is slower work than drafting — using the original
`expToLevel` curve. Heroes unlock by track total level (the summed levels
of a track's unlocked heroes): the first two in each track are free, then
7 / 13 / 19 / 25 / 36 / 47 / 58 — the setup screen shows each locked slot's
level and your current total.

## Monsters

Defined in `js/data.js` with a tick *behaviour* implemented in `js/app.js`:

- `steady` — attacks on schedule, typing or not (Ink Slime, Not-A-Block, Paper Golem)
- `pauseWhileTyping` — only strikes after your typing goes quiet (Eraser Serpent, Ink Knight)
- `idleStrikes` — doubles damage after a few idle seconds (Grasping Grimoire, Tall Dark Stranger)
- `enrage` — attacks up to 4× faster as its HP falls (Purple Griffin, Palimpsest Dragon)

In Typing fights, `pauseWhileTyping` only hits while your average WPM is
below target and `idleStrikes` deals double damage under target pace.

Opening Player/Settings or using Download/Import pauses the fight automatically.
Shortcuts: Ctrl+Alt+P pause/resume, Ctrl+Alt+F focus mode (bare P/F also work outside the editor).

Settings speed/attack are multipliers on each monster's own values.

## Adding a hero or monster

1. Add art: hero preview + sprite in `img/` (recolouring an existing sprite
   via the `filter` field works fine in the meantime), monster art likewise.
2. Add one entry to `HEROES` / `MONSTERS` in `js/data.js`.
3. That's it — grids, unlocks, detail cards and fights pick it up automatically.
   Locked `?` slots are generated padding for the 3×3 grids.

## Migration from the original version

On first load, old cookies (`exp_red`, …) and the old `localStorage.text`
are read into the new save format and then deleted. Levels, settings and
your saved text carry over; an in-progress monster does not (it never
survived a refresh in the original either).

## Not yet / future ideas

- Dedicated sprite art for the poetry/editing heroes (currently recolours).
- More monsters for the remaining locked slots, using existing behaviours
  or new ones in `onMonsterTick`.
- Sound effects, streaks, per-track goals/statistics.
- The haiku syllable estimator is a heuristic by design — manual overrides
  are the source of truth.

## Development

The site is zero-build static files (vanilla ES modules, no bundler) —
any static host works; Docker/nginx is how it's deployed. Around it:

- **Tests**: `npm install && npm test` runs the jsdom behaviour suites
  in `tests/` (run8–run12). CI (`.github/workflows/tests.yml`) runs them
  plus the page-drift and generator checks on every push/PR.
- **Static pages**: `whatis*.html` / `credits*.html` are generated from
  a single source — edit `tools/build_pages.py`, run it, commit the
  regenerated HTML (never edit the HTML directly).
- **Art**: sprite generators live in `tools/art/` — see its README for
  provenance and regeneration commands.
- **Dev server**: `python3 serve.py 8000` serves the site with a
  maxed-out test save (local testing only; excluded from the Docker
  image).

See `docs/INFRASTRUCTURE.md` for what has been hardened and what is
planned next.
