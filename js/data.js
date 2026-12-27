/**
 * data.js — the whole game's content registry.
 *
 * Adding a hero or a monster = adding one entry here (+ dropping art into
 * img/). Everything else (grids, unlocks, behaviours, damage) is driven
 * by these tables.
 *
 * Tracks:
 *   prose   — count words, reach the goal            (original mode)
 *   poetry  — count lines, reach the goal
 *   haiku   — every 5-7-5 stanza is one hit
 *   editing — damage = words added/removed vs. the original text
 *
 * Monster behaviours (tick policies in app.js):
 *   steady           attacks on a fixed interval, whatever you do
 *   pauseWhileTyping only attacks when you haven't typed for a moment
 *   idleStrikes      hits twice as hard after you've been idle a while
 *   enrage           attacks faster and faster as its HP falls
 */

/* ------------------------------ tracks ------------------------------ */

export const TRACKS = [
  { id: "prose",   label: "Prose",   mode: "words", unit: "words",
    blurb: "The classic fight. Every word you write hurts the monster." },
  { id: "poetry",  label: "Poetry",  mode: "lines", unit: "lines",
    blurb: "For verse: damage is dealt per line, not per word." },
  { id: "editing", label: "Editing", mode: "edit",  unit: "changes",
    blurb: "Rework existing text. New words glow green, deletions red. The text is cold, so monsters move at half speed here." },
];

/* ------------------------------ heroes ------------------------------ */
/* 9 slots per track (3×3). Locked slots reuse the "?" silhouette.      */
/* `filter` recolours the base sprite so new heroes can ship before    */
/* dedicated art exists — drop a real sprite in img/set/<id>.gif and   */
/* clear the filter when it's ready.                                   */

const HERO_BASE = {
  red:     { preview: "img/preview/av1.png", sprite: "img/set/novice-mage.gif", magicSet: "red" },
  quin:    { preview: "img/preview/av2.png", sprite: "img/set/quin.gif",        magicSet: "quin" },
  karen:   { preview: "img/preview/av3.png", sprite: "img/set/karen.gif",       magicSet: "karen" },
  selphie: { preview: "img/preview/av4.png", sprite: "img/set/selphie.gif",     magicSet: "selphie" },
};

export const HEROES = [
  /* ---- Prose track ---- */
  { id: "red", track: "prose", name: "Red", ...HERO_BASE.red,
    desc: "A mage from Somewhereshire; rumors say she's trying to hunt a certain carnivore prowling these parts.",
    unlock: null },
  { id: "ghostwriter", track: "prose", name: "Ghostwriter",
    preview: "img/heroes/ghostwriter.png", sprite: "img/heroes/ghostwriter.png", magicSet: "ghostwriter",
    desc: "You've read his books. He got none of the credit. A sheet-ghost with a quill and a manuscript, forever finishing other people's sentences.",
    unlock: null },
  { id: "karen", track: "prose", name: "Karen", ...HERO_BASE.karen,
    desc: "Nearfield's premier bookkeeper, noodle connoisseur, and dragon slayer. Eternally beautiful.",
    unlock: null },
  { id: "quin", track: "prose", name: "Quin", ...HERO_BASE.quin,
    desc: "A scribe returning from the great NaNoWriMo Festival, famous for being an ambidextrous dual-wielder.",
    unlock: null },
  { id: "selphie", track: "prose", name: "Cleaning Witch", ...HERO_BASE.selphie,
    desc: "The worst kind of witch ever. Victimizer of fire demons and heart-eating wizards everywhere.",
    unlock: null },
  { id: "captain-outline", track: "prose", name: "Captain Outline",
    preview: "img/heroes/captain-outline.png", sprite: "img/heroes/captain-outline.png", magicSet: "captain-outline",
    desc: "Every adventure charted, colour-coded and tabbed before departure. Tabs for the tabs. He has never once been surprised, and intends to keep it that way.",
    unlock: null },
  { id: "rose-lightseer", track: "prose", name: "Rose, Seer of Light",
    preview: "img/heroes/rose-lightseer.png", sprite: "img/heroes/rose-lightseer.png", magicSet: "rose-lightseer",
    desc: "A fanfiction writer turned minor god, in the gold robe of her aspect with its sun blazing on her chest. Knits her weapons, sees every timeline, and has strong opinions about your ship. Writes you into the story \u2014 the story fights back.",
    unlock: null },
  { id: "light-kagami", track: "prose", name: "Light Kagami",
    preview: "img/heroes/light-kagami.png", sprite: "img/heroes/light-kagami.png", magicSet: "light-kagami",
    desc: "An honour-roll student with a black notebook and a permanent smirk. He kills monsters the polite way: by writing their names down first. He has already written yours. He is doing you the courtesy of waiting. (Also: an apple a day.)",
    unlock: null },
  { id: "mary-sue", track: "prose", name: "Mary Sue, the Muse",
    preview: "img/heroes/mary-sue.png", sprite: "img/heroes/mary-sue.png", magicSet: "mary-sue",
    desc: "Suspiciously perfect, effortlessly radiant, annoyingly good at everything. Battles fought near her tend to resolve themselves. Inspiration incarnate \u2014 do not tell her we said incarnate, she will embroider it.",
    unlock: null },

  /* ---- Poetry track: lines, and one haiku specialist ---- */
  { id: "wren", track: "poetry", name: "Wren the Versewright", mode: "lines",
    preview: HERO_BASE.quin.preview, sprite: HERO_BASE.quin.sprite,
    magicSet: "quin", filter: "hue-rotate(130deg) saturate(1.3)",
    desc: "Counts in lines, thinks in stanzas. Damage dealt per line written \u2014 quality of the verse is, mercifully, not judged.",
    unlock: null },
  { id: "isamu", track: "poetry", name: "Isamu the Haiku Hermit", mode: "haiku",
    preview: HERO_BASE.selphie.preview, sprite: HERO_BASE.selphie.sprite,
    magicSet: "selphie", filter: "hue-rotate(190deg) saturate(1.4)",
    desc: "Five, seven, five \u2014 or it doesn't count. Each true haiku strikes the monster. Use the syllable counter and correct it by hand when it lies.",
    unlock: null },
  { id: "slam-poet", track: "poetry", name: "The Slam Poet",
    preview: "img/heroes/slam-poet.png", sprite: "img/heroes/slam-poet.png", magicSet: "slam-poet",
    desc: "Backwards beret, microphone always on. Counts finger-snaps per line and quietly judges your outfit. The audience snaps when the monster falls \u2014 that is the rule.",
    unlock: null },
  { id: "meter-maid", track: "poetry", name: "The Meter Maid",
    preview: "img/heroes/meter-maid.png", sprite: "img/heroes/meter-maid.png", magicSet: "meter-maid",
    desc: "Traffic cop of iambic pentameter. Ticket pad out, whistle ready: she fines every wrong-footed line on sight. Your meter has been parked illegally.",
    unlock: null },
  { id: "emily-dickinson", track: "poetry", name: "Emily Dickinson",
    preview: "img/heroes/emily-dickinson.png", sprite: "img/heroes/emily-dickinson.png", magicSet: "emily-dickinson",
    desc: "Amherst's finest recluse. Wrote some 1,800 poems, published almost none, scribbled on envelopes and paper scraps, and weaponised the em-dash. Attacks from inside her room, tied with string.",
    unlock: null },
  { id: "bard", track: "poetry", name: "The Bard",
    preview: "img/heroes/bard.png", sprite: "img/heroes/bard.png", magicSet: "bard",
    desc: "William Shakespeare: ruff collar, skull tucked under one arm, inventing words faster than anyone can keep up, and smug about it. Patron saint of the sonnet and the rhyming couplet.",
    unlock: null },
  { id: "sappho", track: "poetry", name: "Sappho",
    preview: "img/heroes/sappho.png", sprite: "img/heroes/sappho.png", magicSet: "sappho",
    desc: "Ancient Greek lyric legend whose poems survive in fragments \u2014 literal shards of papyrus. Fights in beautiful broken pieces, lyre in hand, a couple of thousand years early and still winning.",
    unlock: null },
  { id: "brel", track: "poetry", name: "Grand Jacques",
    preview: "img/heroes/brel.png", sprite: "img/heroes/brel.png", magicSet: "brel",
    desc: "Grand Jacques: Jacques Brel, the Belgian chansonnier who built cathedrals out of breath and consonants. Sings like every verse is a storm about to break \u2014 vintage microphone in one hand, the other conducting the weather.",
    unlock: null },
  /* TODO: write Lord Vlad's description */
  { id: "lord-vlad", track: "poetry", name: "Lord Vlad",
    preview: "img/heroes/lord-vlad.png", sprite: "img/heroes/lord-vlad.png", magicSet: "lord-vlad",
    desc: "TODO: description to be written.",
    unlock: null },

  /* ---- Editing track: rework existing text ---- */
  { id: "margin", track: "editing", name: "Ms. Margin, Proofreader", mode: "edit",
    preview: HERO_BASE.karen.preview, sprite: HERO_BASE.karen.sprite,
    magicSet: "karen", filter: "hue-rotate(230deg) saturate(1.2)",
    desc: "Every word you add or cut fights back against the monster. Import a draft, then rework it: additions glow green, deletions red.",
    unlock: null },
  { id: "professor-strunk", track: "editing", name: "Professor Strunk",
    preview: "img/heroes/professor-strunk.png", sprite: "img/heroes/professor-strunk.png", magicSet: "professor-strunk",
    desc: "Stern grammarian whose pocket watch is engraved OMIT NEEDLESS WORDS. Ruler at the ready for knuckles, commas and dangling modifiers \u2014 all of which he considers the same offence.",
    unlock: null },
  { id: "beta", track: "editing", name: "Beta the Reader",
    preview: "img/heroes/beta.png", sprite: "img/heroes/beta.png", magicSet: "beta",
    desc: "Magnifying glass permanently attached. Sticky notes on everything, including the sticky notes. Will absolutely leave feedback on paragraphs you deleted years ago.",
    unlock: null },
  { id: "grammar-enforcer", track: "editing", name: "The Grammar Enforcer",
    preview: "img/heroes/grammar-enforcer.png", sprite: "img/heroes/grammar-enforcer.png", magicSet: "grammar-enforcer",
    desc: "Sergeant S.S. \u2014 Sentence Sniper. (The S.S. stands for Sentence Sniper. Definitely not that S.S.) He corrects grammar at red-pen point, armband caret and all. Dangling modifiers will be detained.",
    unlock: null },
  { id: "chekhov", track: "editing", name: "Chekhov's Gunslinger",
    preview: "img/heroes/chekhov.png", sprite: "img/heroes/chekhov.png", magicSet: "chekhov",
    desc: "Every gun introduced in act one must fire by act three \u2014 that is the law he rides by. Bandolier loaded with plot points, revolver polished. Whatever you start, he makes sure you deliver.",
    unlock: null },
  { id: "madame-guillotine", track: "editing", name: "Miss Guillotine",
    preview: "img/heroes/madame-guillotine.png", sprite: "img/heroes/madame-guillotine.png", magicSet: "madame-guillotine",
    desc: "Miss Guillotine edits by beheading. Bloated sentences, dangling clauses, adverbs seen loitering: off with their heads, cleanly, at neck level, with a tricolour ribbon for ceremony.",
    unlock: null },
  { id: "continuity-inspector", track: "editing", name: "The Continuity Inspector",
    preview: "img/heroes/continuity-inspector.png", sprite: "img/heroes/continuity-inspector.png", magicSet: "continuity-inspector",
    desc: "Patrolling your timeline with clipboard and badge. Resurrected characters, swords teleporting between hands, seasons changing mid-scene: all ticketed on the spot.",
    unlock: null },
  { id: "glados", track: "editing", name: "G.L.A.D.O.S.",
    preview: "img/heroes/glados.png", sprite: "img/heroes/glados.png", magicSet: "glados",
    desc: "Genial Literary Assistant, Designed for Optimal Stories. A tin-can cinema robot with bolts through its head and a lit core where its heart should be. It has read every draft you have ever written. Write, or die. (The nameplate is counting.)",
    unlock: null },
  { id: "albus", track: "editing", name: "Albus the Rewriter",
    preview: "img/heroes/albus.png", sprite: "img/heroes/albus.png", magicSet: "albus",
    desc: "Albus went back in time and redid the whole adventure a few times until it worked. Pocket watch, gear emblem, mustard scarf, zero regrets. If this fight goes wrong, Tuesday will simply happen again, better.",
    unlock: null },
];

/** Total-level unlocks by position within a track (0-based index into the
 *  track's hero list). The first two heroes are free; the rest unlock as the
 *  summed levels of the track's unlocked heroes grow. The gaps widen because
 *  each newly unlocked hero starts at level 1 and immediately adds 1 to the
 *  total: 2 (the free heroes) + 5 earned = 7, then +6 each (5 earned + 1 from
 *  the new hero) up to 25, then +11 each (10 earned + 1) up to 58. */
export const TRACK_UNLOCK_TOTALS = [0, 0, 7, 13, 19, 25, 36, 47, 58];

export function trackHeroes(track) { return HEROES.filter((h) => h.track === track); }
export function heroTrackIndex(hero) { return hero ? trackHeroes(hero.track).indexOf(hero) : -1; }
export function heroUnlockTotal(hero) {
  const i = heroTrackIndex(hero);
  return i >= 0 ? (TRACK_UNLOCK_TOTALS[i] || 0) : 0;
}

/** Pad each track out to the full 3×3 grid with locked silhouettes. */
function padTrack(track, slots = 9) {
  const real = HEROES.filter((h) => h.track === track);
  const pad = [];
  for (let i = real.length; i < slots; i += 1) {
    pad.push({ id: `locked-${track}-${i}`, track, name: "?", locked: true,
      preview: "img/preview/0.png", desc: "This hero has yet to answer the call. Keep an eye out for newcomers in development." });
  }
  return [...real, ...pad];
}
export const HERO_GRID = { prose: padTrack("prose"), poetry: padTrack("poetry"), editing: padTrack("editing") };

export function heroById(id) { return HEROES.find((h) => h.id === id) || null; }

/** Effective counting mode for a hero (track heroes inherit the track mode). */
export function heroMode(hero) {
  if (!hero) return "words";
  if (hero.mode) return hero.mode;
  return TRACKS.find((t) => t.id === hero.track)?.mode || "words";
}

/* ------------------------------ monsters ------------------------------ */
/* 9 slots. `interval`/`damage` are the monster's own base values; the  */
/* settings panel multiplies them (see app.js).                          */

export const MONSTERS = [
  { id: "ink-slime", name: "Ink Slime", behavior: "steady",
    preview: "img/monsters/ink-slime.png", sprite: "img/monsters/ink-slime.png", attackSprite: null,
    interval: 1000, damage: 1, winsToUnlock: 0,
    desc: "A spilled pot that learned ambition. Slow even by slime standards \u2014 one damage every second, every second \u2014 it oozes toward you leaving half-finished sentences in its wake." },
  { id: "eraser-serpent", name: "Eraser Serpent", behavior: "pauseWhileTyping",
    preview: "img/monsters/eraser-serpent.png", sprite: "img/monsters/eraser-serpent.png", attackSprite: null,
    interval: 900, damage: 2, winsToUnlock: 0,
    desc: "Half snake, half pencil: a yellow pencil-body with a pink eraser for a tail and strong opinions about your first drafts. It strikes when your typing pauses, which is exactly when it does its rubbing-out." },
  { id: "purple-griffin", name: "Purple Griffin", behavior: "enrage",
    preview: "img/monsters/purple-griffin.png", sprite: "img/monsters/purple-griffin.png", attackSprite: null,
    interval: 1900, damage: 2, winsToUnlock: 1, scale: 1.2,
    desc: "Violet feathers, a lion's muscle, talons like punctuation. Wounded pride makes it faster \u2014 the closer to defeat, the more furiously it swoops. Win one fight to earn its attention." },
  { id: "notablock", name: "Not-A-Block", behavior: "steady",
    preview: "img/preview/m1.png", sprite: "img/1-1.gif", attackSprite: "img/1-2.gif",
    interval: 500, damage: 1, winsToUnlock: 2,
    desc: "A native of the Blocky Woods, this oblong has been ostracized all its life for its strange appearance. Attacks at a steady pace, typing or not. Win two fights to face it." },
  { id: "grasping-grimoire", name: "Grasping Grimoire", behavior: "idleStrikes",
    preview: "img/monsters/grasping-grimoire.png", sprite: "img/monsters/grasping-grimoire.png", attackSprite: null,
    interval: 1100, damage: 2, winsToUnlock: 3,
    desc: "A well-thumbed grimoire that grew a hand, and the hand grabbed a dagger on its way out. The hand does the fighting now, reaching further every moment you stall \u2014 its blows double in force after a few idle seconds. Win three fights to pry it off the shelf." },
  { id: "tall-dark-stranger", name: "Tall Dark Stranger", behavior: "idleStrikes",
    preview: "img/monsters/tall-dark-stranger.png", sprite: "img/monsters/tall-dark-stranger.png", attackSprite: null,
    interval: 1500, damage: 3, winsToUnlock: 5,
    desc: "Very tall. Very black. Very wiggly. It stands perfectly still while you're writing, then somehow appears much closer when you stop. Its blows double in force after a few idle seconds \u2014 keep moving. Win five fights to meet it." },
  { id: "paper-golem", name: "Paper Golem", behavior: "steady",
    preview: "img/monsters/paper-golem.png", sprite: "img/monsters/paper-golem.png", attackSprite: null,
    interval: 1300, damage: 5, winsToUnlock: 6,
    desc: "Built from rejected drafts and crumpled first attempts, held together by tape and spite. Slow, stubborn, and entirely unbothered by your deadline. Steady, heavy blows, typing or not. Win six fights to face it." },
  { id: "dark-knight", name: "Ink Knight", behavior: "pauseWhileTyping",
    preview: "img/monsters/ink-knight.png", sprite: "img/monsters/ink-knight.png", attackSprite: null,
    interval: 800, damage: 4, winsToUnlock: 7,
    desc: "Armour black as a margin note, sword a sharpened quill. Honor-bound, he waits until your fingers still before he strikes \u2014 keep typing and he can only glare. Hits like a falling inkpot when he does strike. Win seven fights to face him." },
  { id: "palimpsest-dragon", name: "Palimpsest Dragon", behavior: "enrage",
    preview: "img/monsters/white-dragon.png", sprite: "img/monsters/white-dragon.png", attackSprite: null,
    interval: 2200, damage: 4, winsToUnlock: 10, scale: 1.85,
    desc: "Snow-white and covered in somebody else's writing \u2014 centuries of notes, margins and marginalia, scrawled across its scales. It has read everything you have ever written, and it did not enjoy it. The more you write against it, the faster it swoops. Absolutely unfair, by design: the final monster. Win ten fights to face it." },
];

function padMonsters(slots = 9) {
  const pad = [];
  for (let i = MONSTERS.length; i < slots; i += 1) {
    pad.push({ id: `locked-monster-${i}`, name: "?", locked: true,
      preview: "img/preview/0.png",
      desc: "This monster has yet to be discovered. Keep an eye out for newcomers in development." });
  }
  return [...MONSTERS, ...pad];
}
export const MONSTER_GRID = padMonsters();

export function monsterById(id) { return MONSTERS.find((m) => m.id === id) || null; }

export const BEHAVIOR_NOTES = {
  steady: "Steady attacks, typing or not.",
  pauseWhileTyping: "Pauses its attacks while you're typing.",
  idleStrikes: "Hits twice as hard when you've gone idle.",
  enrage: "Attacks faster as its HP falls.",
};

/* ------------------------------ themes ------------------------------ */
/* Preserved from the original changeColor(): paper/ink/page + backdrop. */

export const THEMES = {
  "1": { label: "Light Gray", paper: "#ffffff", ink: "#000000", page: "#eeeeee", bg: "img/bg2.png" },
  "2": { label: "Midnight",   paper: "#1a1334", ink: "#999ca7", page: "#26294a", bg: "img/bg6.png" },
  "3": { label: "Bamboo",     paper: "#5a8a81", ink: "#ccf2ff", page: "#51574a", bg: "img/bg3.png" },
  "4": { label: "Latte",      paper: "#eeeade", ink: "#4c3f37", page: "#d5c6b0", bg: "img/bg5.png" },
  "5": { label: "Sea Foam",   paper: "#e0ecf4", ink: "#4d004b", page: "#9ebcda", bg: "img/bg1.png" },
  "6": { label: "Dark Gray",  paper: "#222222", ink: "#eeeeee", page: "#333333", bg: "img/bg4.png" },
  "7": { label: "Mainframe",  paper: "#000000", ink: "#3cff00", page: "#1a1717", bg: "img/hacked.png" },
  "8": { label: "Hydrangea",  paper: "#5e3e67", ink: "#ffc759", page: "#90748a", bg: "img/spooked.png" },
};

/* ------------------------------ settings ------------------------------ */

export const SPEED_OPTIONS = [
  { value: "4",    label: "Pathetic (monster ×4 slower)" },
  { value: "2",    label: "Slow (monster ×2 slower)" },
  { value: "1",    label: "Moderate" },
  { value: "0.5",  label: "Speedy (monster ×2 faster)" },
  { value: "0.25", label: "Turret Gun (monster ×4 faster)" },
];

export const ATTACK_OPTIONS = [
  { value: "0.5", label: "Miniscule (½ damage)" },
  { value: "1",   label: "Unimpressive" },
  { value: "1.5", label: "Strong (×1.5 damage)" },
  { value: "2",   label: "Hulk (×2 damage)" },
  { value: "3",   label: "Exterminator (×3 damage)" },
];

export const FONT_OPTIONS = [
  { value: "'Roboto', sans-serif",        label: "Roboto" },
  { value: "'Anonymous Pro', monospace",  label: "Anonymous Pro" },
  { value: "'Merriweather', serif",       label: "Merriweather" },
  { value: "'Indie Flower', cursive",     label: "Indie Flower" },
  { value: "'Muli', sans-serif",          label: "Muli" },
];

export const SIZE_OPTIONS = [
  { value: "14px", label: "Small" },
  { value: "17px", label: "Medium" },
  { value: "20px", label: "Large" },
  { value: "24px", label: "Larger" },
  { value: "28px", label: "Huge" },
];

/** Editing is slower, deliberate work compared with drafting — and the text
 *  is cold. In edit fights every monster's attack interval is multiplied by
 *  this factor (half as many attacks), so editing isn't fought at drafting pace. */
export const MONSTER_EDIT_INTERVAL_MULT = 2;

export const GOAL_HINTS = {
  words: { unit: "words",   label: "words",   suggested: "500", expPerUnit: 1 },
  lines: { unit: "lines",   label: "lines",   suggested: "20", expPerUnit: 10 },
  haiku: { unit: "haikus",  label: "haikus (5-7-5)", suggested: "3", expPerUnit: 10 },
  edit:  { unit: "changes", label: "word changes", suggested: "50", expPerUnit: 1 },
};
