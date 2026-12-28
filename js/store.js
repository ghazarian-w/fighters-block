/**
 * store.js — persistence.
 *
 * One localStorage key (`fightersblock.v1`) holds everything: per-hero
 * EXP, wins, settings and the in-progress session (text, baseline, HP,
 * progress). The original app kept this in 16 cookies + a stray
 * localStorage `text` entry; load() migrates both and cleans up.
 *
 * Nothing ever leaves the browser.
 */

const KEY = "fightersblock.v1";
const LEGACY_TEXT_KEY = "text";

export const DEFAULT_SETTINGS = {
  // theme: unset = Light Gray, or Dark Gray when the OS/browser is in dark mode
  speedMul: "1",     // monster interval multiplier (settings panel)
  attackMul: "1",    // monster damage multiplier
  font: "'Roboto', sans-serif",
  size: "17px",
  wide: false,
  deleteTextOnLose: false, // opt-in punitive: erase writing on defeat
  // lang: unset = auto-detect from the browser until the user toggles
  // (an explicit choice is then persisted in settings by setLang)
};

export function defaultFighterProgress() {
  const ids = ["red", "karen", "quin", "selphie", "wren", "isamu", "margin",
    "emily-dickinson", "bard", "slam-poet", "sappho", "meter-maid",
    "captain-outline", "ghostwriter", "mary-sue", "professor-strunk", "beta",
    "glados", "rose-lightseer", "albus", "grammar-enforcer",
    "brel", "light-kagami", "chekhov", "madame-guillotine", "continuity-inspector", "lord-vlad",
    "typist", "terminal-operator", "programmer", "stenographer", "telegraph-operator",
    "sysadmin", "hacker", "ai-assistant", "closed-claw"];
  return Object.fromEntries(ids.map((id) => [id, { exp: 0 }]));
}

function emptyState() {
  return {
    version: 1,
    fighters: defaultFighterProgress(),
    wins: 0,
    settings: { ...DEFAULT_SETTINGS },
    session: null, // { heroId, monsterId, mode, goal, baseline, baselineCount, progress, heroHp, phase, syllableOverrides, acknowledged }
    text: "",
  };
}

function safeGet(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, value) {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
function safeRemove(key) {
  try { window.localStorage.removeItem(key); } catch { /* private mode etc. */ }
}

export function storageAvailable() {
  try {
    const t = "__fb_test__";
    window.localStorage.setItem(t, "1");
    window.localStorage.removeItem(t);
    return true;
  } catch { return false; }
}

/* ---------------- legacy migration (cookies + old localStorage) ---------------- */

function legacyCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

function clearLegacyCookie(name) {
  // Expire under every path the cookie could have been set with
  // (explicit /, default current-directory, or no Path attribute),
  // otherwise a legacy cookie survives and migration resurrects EXP.
  const expires = "expires=Thu, 01 Jan 1970 00:00:00 GMT";
  document.cookie = `${name}=; ${expires}; path=/`;
  document.cookie = `${name}=; ${expires}`;
  const dir = window.location.pathname.replace(/[^/]*$/, "");
  if (dir && dir !== "/") document.cookie = `${name}=; ${expires}; path=${dir}`;
}

const LEGACY_COOKIES = [
  "user_hp", "current_fighter", "exp_red", "exp_quin", "exp_karen",
  "exp_selphie", "exp_granted", "exp_temp", "monster_name", "font",
  "speed", "attack", "size", "wide", "color", "words",
];

// Original speed select values (ms) -> multiplier relative to 1000ms base.
const LEGACY_SPEED = { "4000": "4", "2000": "2", "1000": "1", "500": "0.5", "250": "0.25" };
const LEGACY_ATTACK = { "1": "1", "2": "1.5", "3": "1.5", "4": "2", "5": "3" };
const LEGACY_FONTS = {
  roboto: "'Roboto', sans-serif",
  "Anonymous Pro": "'Anonymous Pro', monospace",
  merriweather: "'Merriweather', serif",
  "indie flower": "'Indie Flower', cursive",
  muli: "'Muli', sans-serif",
};

function migrateLegacy(state) {
  const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

  const expRed = num(legacyCookie("exp_red"));
  if (expRed != null) state.fighters.red.exp = Math.max(0, expRed);
  const expKaren = num(legacyCookie("exp_karen"));
  if (expKaren != null) state.fighters.karen.exp = Math.max(0, expKaren);
  // Old sentinel: -1 meant locked. Unlocks are now derived from Red's
  // level, so only keep real progress.
  const expQuin = num(legacyCookie("exp_quin"));
  if (expQuin != null && expQuin > 0) state.fighters.quin.exp = expQuin;
  const expSelphie = num(legacyCookie("exp_selphie"));
  if (expSelphie != null && expSelphie > 0) state.fighters.selphie.exp = expSelphie;

  const speed = legacyCookie("speed");
  if (speed && LEGACY_SPEED[speed]) state.settings.speedMul = LEGACY_SPEED[speed];
  const attack = legacyCookie("attack");
  if (attack && LEGACY_ATTACK[attack]) state.settings.attackMul = LEGACY_ATTACK[attack];
  const font = legacyCookie("font");
  if (font && LEGACY_FONTS[font]) state.settings.font = LEGACY_FONTS[font];
  const size = legacyCookie("size");
  if (size) state.settings.size = size;
  const color = legacyCookie("color");
  if (color) state.settings.theme = color;
  const wide = legacyCookie("wide");
  if (wide) state.settings.wide = wide === "wide";

  const oldText = safeGet(LEGACY_TEXT_KEY);
  if (oldText) state.text = oldText;

  LEGACY_COOKIES.forEach(clearLegacyCookie);
  safeRemove(LEGACY_TEXT_KEY);
  return state;
}

/* ---------------- public API ---------------- */

export function load() {
  const raw = safeGet(KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const state = { ...emptyState(), ...parsed };
      state.fighters = { ...defaultFighterProgress(), ...(parsed.fighters || {}) };
      state.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
      return state;
    } catch { /* corrupted save: fall through to migration/fresh */ }
  }
  return migrateLegacy(emptyState());
}

export function save(state) {
  return safeSet(KEY, JSON.stringify(state));
}

export function saveExists() {
  return safeGet(KEY) !== null;
}

export function wipe() {
  safeRemove(KEY);
  safeRemove(LEGACY_TEXT_KEY);
  LEGACY_COOKIES.forEach(clearLegacyCookie);
}
