/**
 * app.js — Fighter's Block engine + UI.
 *
 * Vanilla ES modules, no build step, no backend: `python3 -m http.server`
 * (or any static host) is all it needs.
 *
 * Game flow: setup (pick hero/monster/goal) -> fighting -> won/lost.
 * The session is persisted continuously, so a refresh mid-fight resumes
 * exactly where you left off. Modes: words | lines | haiku | edit.
 */

import {
  TRACKS, HEROES, HERO_GRID, MONSTER_GRID, THEMES, BEHAVIOR_NOTES, GOAL_HINTS,
  SPEED_OPTIONS, ATTACK_OPTIONS, FONT_OPTIONS, SIZE_OPTIONS,
  heroById, monsterById, heroMode, heroUnlockTotal, TRACK_UNLOCK_TOTALS, MONSTER_EDIT_INTERVAL_MULT,
} from "./data.js";
import { load, save, wipe, storageAvailable } from "./store.js";
import {
  countWords, countLines, lineSyllables, haikuProgress, diffWords,
  escapeHtml, expToLevel, expForLevel, HAIKU_PATTERN,
} from "./text.js";

const $ = (id) => document.getElementById(id);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------- state ------------------------------- */

let state = load();
let selectedTrack = "prose";
let selectedHeroId = "red";
let selectedMonsterId = "notablock";
let selectedHeroSlot = HERO_GRID["prose"][0];
let selectedMonsterSlot = MONSTER_GRID[0];
let goalDirty = false;
let paused = false;
let tickTimer = null;
let attackSwapTimer = null;
let magicHideTimer = null;
let magicCounter = 0;
let lastTypeAt = Date.now();
let saveTimer = null;

const editor = $("editor");

function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(state), 250);
}
function saveNow() { clearTimeout(saveTimer); save(state); }

function expOf(heroId) { return state.fighters[heroId]?.exp || 0; }
function levelOf(heroId) { return expToLevel(expOf(heroId)); }

function unlockedHeroIds(track) {
  const ids = new Set();
  let total = 0;
  HEROES.filter((h) => h.track === track).forEach((h, i) => {
    const need = i < 2 ? 0 : (TRACK_UNLOCK_TOTALS[i] || 0);
    if (total >= need || expOf(h.id) > 0) { // EXP > 0: grandfathered from the old unlock system
      ids.add(h.id);
      total += levelOf(h.id);
    }
  });
  return ids;
}

function totalLevelOf(track) {
  const ids = unlockedHeroIds(track);
  return HEROES.filter((h) => ids.has(h.id)).reduce((sum, h) => sum + levelOf(h.id), 0);
}

function heroUnlocked(hero) {
  if (!hero || hero.locked) return false;
  return unlockedHeroIds(hero.track).has(hero.id);
}

function trackLabel(track) {
  return TRACKS.find((t) => t.id === track)?.label || track;
}

function monsterUnlocked(monster) {
  if (!monster || monster.locked) return false;
  return state.wins >= (monster.winsToUnlock || 0);
}

/* ------------------------------- toast ------------------------------- */

let toastTimer = null;
function toast(msg, ms = 3200) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

/* ------------------------------- pause / focus ------------------------------- */

function updatePauseBtn() {
  $("pauseBtn").innerHTML = `${paused ? "Resume" : "Pause"} <span class="kbd">Ctrl+Alt+P</span>`;
  $("pauseBtn").setAttribute("aria-pressed", String(paused));
}

function setPaused(v, announce = true) {
  paused = v;
  const s = session();
  if (s) { s.paused = v; saveSoon(); }
  updatePauseBtn();
  updateHud();
  if (announce && !document.hidden) toast(v ? "Paused. The monster waits (uncharacteristically patient)." : "Fight on!");
}

function togglePause() {
  if (!session() || $("fightView").hidden) return;
  setPaused(!paused);
}

/** Pause automatically when a menu / file dialog opens mid-fight. Returns true if it paused. */
function autoPause(reason) {
  const s = session();
  if (!s || s.phase !== "fighting" || paused) return false;
  setPaused(true, false);
  toast(`Paused ${reason} — press Resume (Ctrl+Alt+P) when you're back.`, 4200);
  return true;
}

function toggleFocusMode() {
  if ($("fightView").hidden) return;
  const on = document.body.classList.toggle("focus");
  $("focusBtn").setAttribute("aria-pressed", String(on));
  if (on) editor.focus();
  toast(on ? "Focus mode: just the bars and numbers. Ctrl+Alt+F to restore the stage." : "Focus mode off.", 2200);
}

/* ------------------------------- settings ------------------------------- */

function applySettings() {
  const s = state.settings;
  const theme = THEMES[s.theme] || THEMES["1"];
  const root = document.documentElement.style;
  root.setProperty("--paper", theme.paper);
  root.setProperty("--ink", theme.ink);
  root.setProperty("--page", theme.page);
  document.body.style.backgroundColor = theme.page;
  document.body.classList.toggle("wide", !!s.wide);
  editor.style.fontFamily = s.font;
  editor.style.fontSize = s.size;
  $("stage").style.backgroundImage = `url('${theme.bg}')`;
  $("speedSelect").value = String(s.speedMul);
  $("attackSelect").value = String(s.attackMul);
  $("fontSelect").value = s.font;
  $("sizeSelect").value = s.size;
  $("themeSelect").value = String(s.theme);
  $("wideSelect").value = s.wide ? "wide" : "narrow";
}

function fillSelect(id, options) {
  const el = $(id);
  el.innerHTML = options.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join("");
}

function initSettingsControls() {
  fillSelect("speedSelect", SPEED_OPTIONS);
  fillSelect("attackSelect", ATTACK_OPTIONS);
  fillSelect("fontSelect", FONT_OPTIONS);
  fillSelect("sizeSelect", SIZE_OPTIONS);
  fillSelect("themeSelect", Object.entries(THEMES).map(([v, t]) => ({ value: v, label: t.label })));

  const on = (id, fn) => $(id).addEventListener("change", (e) => { fn(e.target.value); saveSoon(); applySettings(); scheduleTick(); renderMonsterDetail(); });
  on("speedSelect", (v) => { state.settings.speedMul = v; });
  on("attackSelect", (v) => { state.settings.attackMul = v; });
  on("fontSelect", (v) => { state.settings.font = v; });
  on("sizeSelect", (v) => { state.settings.size = v; });
  on("themeSelect", (v) => { state.settings.theme = v; });
  on("wideSelect", (v) => { state.settings.wide = v === "wide"; });
}

/* ------------------------------- favicon ------------------------------- */

function setFavicon(hpFrac) {
  const n = hpFrac > 0.8 ? 5 : hpFrac > 0.6 ? 4 : hpFrac > 0.4 ? 3 : hpFrac > 0.2 ? 2 : 1;
  $("favicon").href = `img/favicon${n}.png`;
}

/* ------------------------------- setup screen ------------------------------- */

function unlockProgressText(hero) {
  if (!hero) return "";
  const need = heroUnlockTotal(hero);
  if (!need) return "";
  const total = totalLevelOf(hero.track);
  if (total >= need) return "";
  return `Locked: reach total ${trackLabel(hero.track)} level ${need} \u2014 currently ${total} (${need - total} to go). Level up any ${trackLabel(hero.track)} hero to raise the total.`;
}

function renderHeroGrid() {
  const grid = $("heroGrid");
  const slots = HERO_GRID[selectedTrack];
  grid.innerHTML = "";
  for (const hero of slots) {
    const unlocked = heroUnlocked(hero);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot" + (unlocked ? "" : " locked");
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(selectedHeroSlot === hero && unlocked));
    const need = heroUnlockTotal(hero);
    btn.setAttribute("aria-label", unlocked ? hero.name
      : (hero.locked ? "? (locked)" : `Locked hero \u2014 unlocks at total ${trackLabel(hero.track)} level ${need}`));
    const img = document.createElement("img");
    img.src = unlocked ? hero.preview : "img/preview/0.png"; // obscured until unlocked
    img.alt = "";
    img.className = "pixelated";
    if (unlocked && hero.filter) img.style.filter = hero.filter;
    btn.appendChild(img);
    if (!unlocked && !hero.locked && need) {
      const badge = document.createElement("span");
      badge.className = "unlock-badge";
      badge.textContent = `Lv ${need}`;
      btn.appendChild(badge);
    }
    btn.addEventListener("click", () => {
      selectedHeroSlot = hero;
      selectedHeroId = hero.id;
      renderHeroGrid();
      renderHeroDetail();
      renderMonsterDetail();
      syncFightBtn();
      if (unlocked) syncGoalHint();
    });
    grid.appendChild(btn);
  }
}

function renderHeroDetail() {
  const hero = (selectedHeroSlot && HERO_GRID[selectedTrack].includes(selectedHeroSlot))
    ? selectedHeroSlot
    : (HERO_GRID[selectedTrack].find((h) => h.id === selectedHeroId) || HERO_GRID[selectedTrack][0]);
  const box = $("heroDetail");
  if (!hero) { box.innerHTML = ""; return; }
  if (hero.locked) {
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(hero.desc)}</p>`;
    return;
  }
  if (!heroUnlocked(hero)) {
    const need = heroUnlockTotal(hero);
    box.innerHTML = `<h3>Locked hero</h3>
    <div class="meta">Unlocks at total ${escapeHtml(trackLabel(hero.track))} level ${need}</div>
    <p class="unlock-progress">${escapeHtml(unlockProgressText(hero))}</p>
    <p>Every level gained by any ${escapeHtml(trackLabel(hero.track))} hero raises your ${escapeHtml(trackLabel(hero.track))} total \u2014 spread the love, or pour it all into one favourite. Both work.</p>`;
    return;
  }
  const lvl = levelOf(hero.id);
  const exp = expOf(hero.id);
  const nextNeed = expForLevel(lvl + 1);
  box.innerHTML = `
    <h3>${escapeHtml(hero.name)} (Level ${lvl})</h3>
    <div class="meta">${exp} EXP \u00b7 next level at ${nextNeed} EXP \u00b7 ${escapeHtml(trackLabel(hero.track))} total level ${totalLevelOf(hero.track)}</div>
    <p>${escapeHtml(hero.desc)}</p>`;
}

function effectiveMonsterStats(monster, mode) {
  const m = mode || session()?.mode || "words";
  const slow = m === "edit" ? MONSTER_EDIT_INTERVAL_MULT : 1; // cold text: monsters crawl in Editing
  const interval = Math.round((monster.interval || 1000) * parseFloat(state.settings.speedMul || "1") * slow);
  const damage = Math.max(1, Math.round((monster.damage || 1) * parseFloat(state.settings.attackMul || "1")));
  return { interval, damage };
}

function renderMonsterGrid() {
  const grid = $("monsterGrid");
  grid.innerHTML = "";
  for (const monster of MONSTER_GRID) {
    const unlocked = monsterUnlocked(monster);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot" + (unlocked ? "" : " locked");
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(selectedMonsterSlot === monster && unlocked));
    btn.setAttribute("aria-label", unlocked ? monster.name : `${monster.name} (locked)`);
    const img = document.createElement("img");
    img.src = monster.preview;
    img.alt = "";
    img.className = "pixelated";
    if (monster.filter) img.style.filter = monster.filter;
    btn.appendChild(img);
    btn.addEventListener("click", () => {
      selectedMonsterSlot = monster;
      selectedMonsterId = monster.id;
      renderMonsterGrid();
      renderMonsterDetail();
      syncFightBtn();
    });
    grid.appendChild(btn);
  }
}

function renderMonsterDetail() {
  const monster = selectedMonsterSlot || MONSTER_GRID[0];
  const box = $("monsterDetail");
  if (!monster) { box.innerHTML = ""; return; }
  if (monster.locked) {
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(monster.desc)}</p>`;
    return;
  }
  const heroModeNow = heroMode(heroById(selectedHeroId));
  const { interval, damage } = effectiveMonsterStats(monster, heroModeNow);
  let lockNote = "";
  if (heroModeNow === "edit") {
    lockNote += `<p class="unlock-progress">Cold text: in this Editing fight the monster attacks half as often.</p>`;
  }
  if (!monsterUnlocked(monster)) {
    lockNote = `<p class="unlock-progress">Win ${monster.winsToUnlock} fight${monster.winsToUnlock === 1 ? "" : "s"} to face this monster (${state.wins} won so far).</p>`;
  }
  box.innerHTML = `
    <h3>${escapeHtml(monster.name)}</h3>
    <div class="meta">Attacks every ${(interval / 1000).toFixed(1)}s · ${damage} damage · ${escapeHtml(BEHAVIOR_NOTES[monster.behavior] || "")}</div>
    <p>${escapeHtml(monster.desc)}</p>${lockNote}`;
}

function syncGoalHint() {
  const hero = heroById(selectedHeroId);
  const mode = heroMode(hero);
  const hint = GOAL_HINTS[mode];
  $("goalUnit").textContent = hint.label;
  $("goalHint").textContent =
    mode === "edit" ? "Tip: paste or import the draft you want to rework first — Fight! takes it as the original."
    : mode === "haiku" ? "Tip: only lines that make a true 5-7-5 haiku count. Correct syllables by hand in the counter."
    : "";
  const input = $("goalInput");
  if (!goalDirty) input.value = hint.suggested;
  input.max = mode === "lines" ? 10000 : mode === "haiku" ? 1000 : 100000;
}

function syncFightBtn() {
  const heroReady = heroUnlocked(heroById(selectedHeroId));
  const monsterReady = monsterUnlocked(monsterById(selectedMonsterId));
  $("fightBtn").disabled = !(heroReady && monsterReady);
}

function renderSetup() {
  const track = TRACKS.find((t) => t.id === selectedTrack);
  document.querySelectorAll(".track-tab").forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.track === selectedTrack));
  });
  $("trackBlurb").textContent = track ? `${track.blurb} Total ${track.label} level: ${totalLevelOf(track.id)}.` : "";
  renderHeroGrid();
  renderHeroDetail();
  renderMonsterGrid();
  renderMonsterDetail();
  syncGoalHint();
  syncFightBtn();
  const resume = $("resumeNote");
  resume.hidden = true;
}

/* ------------------------------- fight engine ------------------------------- */

function session() { return state.session; }

function baselineCountFor(text, mode) {
  if (mode === "words" || mode === "edit") return countWords(text);
  if (mode === "lines") return countLines(text);
  if (mode === "haiku") return haikuProgress(text, {}).verses;
  return 0;
}

/** Raw (non-monotonic) progress of `text` under the active session. */
function rawProgress(text, s) {
  switch (s.mode) {
    case "words": return countWords(text) - s.baselineCount;
    case "lines": return countLines(text) - s.baselineCount;
    case "haiku": return haikuProgress(text, s.syllableOverrides || {}).verses - (s.baselineCount || 0);
    case "edit": return diffWords(s.baseline || "", text).churn;
    default: return 0;
  }
}

function updateProgressFromText() {
  const s = session();
  if (!s) return;
  const raw = rawProgress(editor.value, s);
  // Deleting text never heals the monster: progress only moves forward.
  s.progress = Math.max(s.progress || 0, raw, 0);
  if (s.phase === "fighting" && s.progress >= s.goal) winFight();
  updateHud();
}

function barColor(frac) {
  return frac > 0.8 ? "#78ae8c" : frac > 0.6 ? "#c1d193" : frac > 0.4 ? "#ffe5a3" : frac > 0.2 ? "#f6ba9e" : "#e5959e";
}

function updateHud() {
  const s = session();
  if (!s) return;
  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  const monsterHp = Math.max(0, s.goal - (s.progress || 0));
  const mFrac = s.goal > 0 ? monsterHp / s.goal : 0;
  const hFrac = clamp((s.heroHp || 0) / 100, 0, 1);
  $("hudMonsterName").textContent = monster ? monster.name : "Monster";
  $("hudMonsterHp").textContent = monsterHp;
  $("hudMonsterTotal").textContent = s.goal;
  $("hudHeroName").textContent = hero ? hero.name : "Fighter";
  $("hudHeroHp").textContent = Math.max(0, s.heroHp || 0);
  $("pausedNote").hidden = !paused;
  const mb = $("monsterBar");
  const hb = $("heroBar");
  mb.style.width = `${mFrac * 100}%`;
  mb.style.backgroundColor = barColor(mFrac);
  hb.style.width = `${hFrac * 100}%`;
  hb.style.backgroundColor = barColor(hFrac);
  const stepped = mFrac > 0.8 ? 1 : mFrac > 0.6 ? 0.8 : mFrac > 0.4 ? 0.6 : mFrac > 0.2 ? 0.4 : 0.2;
  $("monsterSprite").style.opacity = String(stepped);
  setFavicon(hFrac);
}

/* ----- monster ticking with per-behaviour policies ----- */

function effectiveIntervalMs() {
  const s = session();
  if (!s) return 1000;
  const monster = monsterById(s.monsterId);
  if (!monster) return 1000;
  let ms = (monster.interval || 1000) * parseFloat(state.settings.speedMul || "1");
  if (s.mode === "edit") ms *= MONSTER_EDIT_INTERVAL_MULT; // cold text slows the monster
  if (monster.behavior === "enrage") {
    const frac = s.goal > 0 ? Math.max(0, s.goal - (s.progress || 0)) / s.goal : 0;
    ms *= 0.25 + 0.75 * frac; // four times faster near death
  }
  return Math.max(60, ms);
}

function scheduleTick() {
  clearTimeout(tickTimer);
  tickTimer = setTimeout(onMonsterTick, effectiveIntervalMs());
}

function onMonsterTick() {
  const s = session();
  if (!s || s.phase !== "fighting" || paused || document.hidden) {
    scheduleTick();
    return;
  }
  const monster = monsterById(s.monsterId);
  if (!monster) return;
  const now = Date.now();
  const idleMs = now - lastTypeAt;
  let dmg = monster.damage || 1;
  let strike = true;

  switch (monster.behavior) {
    case "pauseWhileTyping":
      strike = idleMs >= 1500;
      break;
    case "idleStrikes":
      strike = idleMs >= 1200;
      if (idleMs >= 4000) dmg *= 2;
      break;
    case "enrage":
    case "steady":
    default:
      strike = true;
  }
  if (strike) dealDamage(Math.max(1, Math.round(dmg * parseFloat(state.settings.attackMul || "1"))), monster);
  scheduleTick();
}

function dealDamage(amount, monster) {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  s.heroHp = Math.max(0, (s.heroHp || 0) - amount);

  const flash = $("damageFlash");
  if (!reducedMotion) {
    flash.classList.remove("hit");
    void flash.offsetWidth; // restart animation
    flash.classList.add("hit");
    const el = $("monsterSprite");
    el.classList.remove("lunge-monster");
    void el.offsetWidth;
    el.classList.add("lunge-monster");
  }
  if (monster.attackSprite) {
    const el = $("monsterSprite");
    el.src = monster.attackSprite;
    clearTimeout(attackSwapTimer);
    attackSwapTimer = setTimeout(() => { el.src = monster.sprite; }, 300);
  }
  updateHud();
  saveSoon();
  if (s.heroHp <= 0) loseFight();
}

function heal(amount = 1) {
  const s = session();
  if (!s || paused || s.phase !== "fighting") return;
  s.heroHp = clamp((s.heroHp || 0) + amount, 0, 100);
  const hero = heroById(s.heroId);
  if (hero && hero.magicSet && !reducedMotion) {
    const magic = $("magicSprite");
    magicCounter += 1;
    magic.src = `img/set/${hero.magicSet}/${magicCounter % 10}.png`;
    magic.classList.add("show");
    clearTimeout(magicHideTimer);
    magicHideTimer = setTimeout(() => magic.classList.remove("show"), 160);
  }
}

/* ----- win / lose ----- */

function newlyUnlockedHeroes(beforeIds) {
  return HEROES.filter((h) => !beforeIds.has(h.id) && heroUnlocked(h));
}

function winFight() {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  s.phase = "won";
  s.heroHp = clamp(s.heroHp || 0, 0, 100);
  if (!state.fighters[s.heroId]) state.fighters[s.heroId] = { exp: 0 };
  const unlockedBefore = new Set(HEROES.filter((h) => heroUnlocked(h)).map((h) => h.id));
  const expGain = s.goal * (GOAL_HINTS[s.mode]?.expPerUnit || 1);
  state.fighters[s.heroId].exp += expGain;
  state.wins += 1;

  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  $("endTitle").textContent = "Victory!";
  $("endText").textContent =
    `${hero ? hero.name : "Your hero"} defeated ${monster ? monster.name : "the monster"}! ` +
    `+${expGain} EXP (now Level ${levelOf(s.heroId)}). The monster was never the real blocker, was it?`;
  showEndOverlaySoon();
  const unlockMsgs = newlyUnlockedHeroes(unlockedBefore).map((h) => `${h.name} joined the fight! (${trackLabel(h.track)} total level reached.)`);
  saveNow();
  updateHud();
  setTimeout(() => {
    toast(`Victory! +${expGain} EXP`);
    unlockMsgs.forEach((m, i) => setTimeout(() => toast(m, 4200), 1400 * (i + 1)));
  }, 350);
}

function loseFight() {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  s.phase = "lost";
  $("endTitle").textContent = "Knocked out!";
  $("endText").textContent =
    "Your hero is down — but your words are still on the page, and that's the part that counts. " +
    "Download your text, catch your breath, and pick a slower monster next time.";
  saveNow();
  updateHud();
  showEndOverlaySoon();
}

function showEndOverlaySoon() {
  const s = session();
  if (!s || s.acknowledged) return;
  setTimeout(() => {
    if (session() && !session().acknowledged) $("endOverlay").hidden = false;
  }, 450);
}

/* ------------------------------- side panels ------------------------------- */

let syllableTimer = null;
function scheduleSyllableRender() {
  clearTimeout(syllableTimer);
  syllableTimer = setTimeout(renderSyllablePanel, 200);
}

function renderSyllablePanel() {
  const s = session();
  const panel = $("syllablePanel");
  if (!s || (s.mode !== "lines" && s.mode !== "haiku")) { panel.hidden = true; return; }
  panel.hidden = false;
  const list = $("syllableList");
  const lines = lineSyllables(editor.value, s.syllableOverrides || {});
  $("syllableNote").textContent = s.mode === "haiku"
    ? "Each valid 5-7-5 stanza deals one hit. Estimates can be wrong — type the true count for a line and press Enter."
    : "Damage counts lines. Type a true syllable count for any line to pin it (estimates are a heuristic).";

  if (lines.length === 0) {
    list.innerHTML = `<p class="note">No lines yet. Press Enter to start a new line.</p>`;
    return;
  }

  const row = (line, target) => {
    const cls = target == null ? "" : line.syllables === target ? "" : " bad";
    const tag = line.manual ? '<span class="manual-tag">manual</span>' : "";
    return `<div class="syl-line">
      <span class="syl-text" title="${escapeHtml(line.text)}">${escapeHtml(line.text.trim())}</span>
      ${tag}
      <span class="syl-count${cls}">${line.syllables}syl</span>
      <input type="number" min="0" max="40" inputmode="numeric"
        data-line-index="${line.index}"
        value="${line.manual ? line.syllables : ""}"
        placeholder="${line.estimated}" aria-label="Syllable count for line: ${escapeHtml(line.text.trim())}">
    </div>`;
  };

  let html = "";
  if (s.mode === "haiku") {
    const { stanzas, partial } = haikuProgress(editor.value, s.syllableOverrides || {});
    stanzas.forEach((st, i) => {
      html += `<div class="stanza-head">Haiku ${i + 1} — ${st.counts.join(" · ")}
        <span class="${st.valid ? "ok" : "nope"}">${st.valid ? "✓ counts!" : "✗ needs 5-7-5"}</span></div>`;
      st.lines.forEach((l, j) => { html += row(l, HAIKU_PATTERN[j]); });
    });
    if (partial.length) {
      html += `<div class="stanza-head">Next haiku…</div>`;
      partial.forEach((l, j) => { html += row(l, HAIKU_PATTERN[j]); });
    }
  } else {
    html = lines.map((l) => row(l, null)).join("");
  }
  list.innerHTML = html;
  list.querySelectorAll("input[data-line-index]").forEach((input) => {
    input.addEventListener("change", () => {
      const idx = input.dataset.lineIndex;
      const val = parseInt(input.value, 10);
      if (!s.syllableOverrides) s.syllableOverrides = {};
      if (input.value.trim() === "" || Number.isNaN(val)) delete s.syllableOverrides[idx];
      else s.syllableOverrides[idx] = clamp(val, 0, 40);
      saveSoon();
      updateProgressFromText();
      renderSyllablePanel();
    });
  });
}

let diffTimer = null;
function scheduleDiffRender() {
  clearTimeout(diffTimer);
  diffTimer = setTimeout(renderDiff, 250);
}

function renderDiff() {
  const s = session();
  const view = $("diffView");
  if (!s || s.mode !== "edit") { view.hidden = true; return; }
  view.hidden = false;
  const diff = diffWords(s.baseline || "", editor.value);
  $("diffChurn").textContent = diff.tooLarge ? "" : `(${diff.churn} change${diff.churn === 1 ? "" : "s"})`;
  if (diff.tooLarge) {
    $("diffContent").innerHTML = `<em>Diff preview paused for very large texts — keep writing, your changes still count.</em>`;
    return;
  }
  $("diffContent").innerHTML = diff.ops.map((op) => {
    const t = escapeHtml(op.text);
    return op.type === "add" ? `<ins>${t}</ins>` : op.type === "del" ? `<del>${t}</del>` : t;
  }).join("");
}

function refreshModePanels() {
  const s = session();
  const isSyllable = !!s && (s.mode === "lines" || s.mode === "haiku");
  $("syllablePanel").hidden = !isSyllable;
  $("diffView").hidden = !(s && s.mode === "edit");
  if (isSyllable) renderSyllablePanel();
}

/* ------------------------------- view switching ------------------------------- */

function showSetup() {
  $("setupView").hidden = false;
  $("fightView").hidden = true;
  document.body.classList.remove("fighting");
  document.body.classList.remove("focus");
  clearTimeout(tickTimer);
  renderSetup();
}

function showFight() {
  const s = session();
  if (!s) return;
  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  $("setupView").hidden = true;
  $("fightView").hidden = false;
  document.body.classList.add("fighting");
  document.body.classList.remove("focus");
  $("focusBtn").setAttribute("aria-pressed", "false");

  editor.value = state.text || "";
  const placeholders = {
    words: "Hello, adventurer! Keep writing to hurt the monster — pause it any time from the toolbar above.",
    lines: "Write a line, press Enter, write another. Every line hits the monster.",
    haiku: "Five syllables, then seven, then five. Three true lines = one hit. The syllable counter is on the side.",
    edit: "Rework your text here. Additions glow green and deletions red in the changes view below.",
  };
  editor.placeholder = placeholders[s.mode] || placeholders.words;

  const hs = $("heroSprite");
  hs.src = hero ? hero.sprite : "";
  hs.style.filter = hero && hero.filter ? hero.filter : "";
  const ms = $("monsterSprite");
  ms.src = monster ? monster.sprite : "";
  ms.style.filter = monster && monster.filter ? monster.filter : "";
  const mScale = monster && monster.scale ? monster.scale : 1;
  ms.style.width = `${110 * mScale}px`;
  ms.style.height = `${110 * mScale}px`;
  ms.style.opacity = "1";

  paused = !!s.paused;
  updatePauseBtn();

  applySettings();
  refreshModePanels();
  updateProgressFromText();
  updateHud();
  lastTypeAt = Date.now();
  scheduleTick();
  if (s.phase === "won" || s.phase === "lost") {
    $("endTitle").textContent = s.phase === "won" ? "Victory!" : "Knocked out!";
    $("endText").textContent = s.phase === "won"
      ? "You already won this fight — your EXP is banked. Keep writing, download your text, or find a new monster."
      : "This fight already ended with your hero knocked out. Your words are safe on the page.";
    if (!s.acknowledged) $("endOverlay").hidden = false;
  }
  editor.focus();
}

/* ------------------------------- starting / ending fights ------------------------------- */

function startFight() {
  const hero = heroById(selectedHeroId);
  const monster = monsterById(selectedMonsterId);
  if (!hero || !heroUnlocked(hero)) { toast("That hero is still locked."); return; }
  if (!monster || !monsterUnlocked(monster)) { toast("That monster is still locked."); return; }
  const mode = heroMode(hero);
  const hint = GOAL_HINTS[mode];
  const goal = parseInt($("goalInput").value, 10);
  const max = mode === "lines" ? 10000 : mode === "haiku" ? 1000 : 100000;
  if (!Number.isFinite(goal) || goal < 1 || goal > max) {
    toast(`Enter a goal between 1 and ${max} ${hint.label}.`);
    $("goalInput").focus();
    return;
  }
  const text = editor.value || state.text || "";
  state.session = {
    heroId: hero.id,
    monsterId: monster.id,
    mode,
    goal,
    baseline: mode === "edit" ? text : "",
    baselineCount: baselineCountFor(text, mode),
    progress: 0,
    heroHp: 100,
    phase: "fighting",
    paused: false,
    acknowledged: false,
    syllableOverrides: {},
  };
  state.text = text;
  // The setup screen shares the fight editor's text; keep them in sync.
  saveNow();
  showFight();
  saveSoon();
}

function abandonToSetup(clearText) {
  state.session = null;
  if (clearText) { state.text = ""; editor.value = ""; }
  else state.text = editor.value;
  paused = false;
  $("endOverlay").hidden = true;
  closeDrawers();
  saveNow();
  showSetup();
  // Re-sync selections to the last-used track for a smooth next fight.
  if (state.text) toast("Kept your writing. Pick a hero and monster, then Fight! again.");
}

/* ------------------------------- editor events ------------------------------- */

editor.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.setRangeText("\t", start, end, "end");
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  }
});

editor.addEventListener("input", (e) => {
  const inputType = e.inputType || "";
  const isInsert = inputType.startsWith("insert") || inputType === "" ;
  if (isInsert) {
    lastTypeAt = Date.now();
    heal(1);
  } else if (inputType.startsWith("history")) {
    lastTypeAt = Date.now();
  }
  state.text = editor.value;
  updateProgressFromText();
  scheduleSyllableRender();
  scheduleDiffRender();
  saveSoon();
  // Deleting text in edit mode counts as damage too; that's handled by
  // the diff churn in rawProgress. In other modes progress never drops.
});

/* ------------------------------- toolbar / drawers ------------------------------- */

function closeDrawers() {
  document.querySelectorAll(".drawer").forEach((d) => {
    d.classList.remove("open");
    d.setAttribute("aria-hidden", "true");
  });
}

function toggleDrawer(id) {
  const el = $(id);
  const willOpen = !el.classList.contains("open");
  closeDrawers();
  if (willOpen) {
    autoPause("while the menu is open");
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    if (id === "playerDrawer") renderPlayerDrawer();
    el.querySelector("button, select")?.focus();
  }
}

function renderPlayerDrawer() {
  const s = session();
  const hero = s ? heroById(s.heroId) : heroById(selectedHeroId);
  const monster = s ? monsterById(s.monsterId) : monsterById(selectedMonsterId);
  let html = "";
  if (hero && !hero.locked) {
    const lvl = levelOf(hero.id);
    const exp = expOf(hero.id);
    html += `<p><strong>${escapeHtml(hero.name)}</strong> — Level ${lvl}<br>${exp} EXP (next level at ${expForLevel(lvl + 1)} EXP)</p>`;
    for (const t of TRACKS) {
      const total = totalLevelOf(t.id);
      const next = HEROES.filter((h) => h.track === t.id && !heroUnlocked(h))
        .sort((a, b) => heroUnlockTotal(a) - heroUnlockTotal(b))[0];
      html += next
        ? `<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 next hero unlocks at total level ${heroUnlockTotal(next)} (${Math.max(0, heroUnlockTotal(next) - total)} to go). Keep levelling any ${escapeHtml(t.label)} heroes.</p>`
        : `<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 every ${escapeHtml(t.label)} hero is awake and ready. \u2713</p>`;
    }
  }
  html += `<p>Fights won: <strong>${state.wins}</strong>`;
  if (monster && !monster.locked) {
    const { interval, damage } = effectiveMonsterStats(monster, s ? s.mode : heroMode(hero));
    html += `<br>Facing: <strong>${escapeHtml(monster.name)}</strong> — every ${(interval / 1000).toFixed(1)}s, ${damage} damage`;
  }
  html += `</p>`;
  $("playerStats").innerHTML = html;
}

/* ------------------------------- download / import / copy ------------------------------- */

function downloadText() {
  const wasPaused = autoPause("to save your text");
  const s = session();
  const name = s ? `fighters-block-${s.mode}.txt` : "fighters-block.txt";
  const blob = new Blob([editor.value || state.text || ""], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(wasPaused ? `Saved your text as ${name}. Fight paused — Resume with Ctrl+Alt+P.` : "Saved your text as " + name);
}

async function importTextFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    applyImportedText(text);
  } catch {
    toast("Couldn't read that file — try a plain .txt.");
  }
}

function applyImportedText(text) {
  editor.value = text;
  state.text = text;
  const s = session();
  if (s) {
    if (s.mode === "edit") {
      s.baseline = text;
      s.progress = 0;
      toast("Imported as the original text. Now rework it — changes will glow below.");
    } else {
      s.baselineCount = baselineCountFor(text, s.mode);
      s.syllableOverrides = {};
      toast("Text imported. Your fight continues from here.");
    }
    if (s.phase === "won" || s.phase === "lost") {
      // Importing to start over on the same monster: fresh attempt.
      if (s.mode === "edit") { s.phase = "fighting"; s.heroHp = 100; s.progress = 0; }
    }
  } else {
    toast("Text imported into your page.");
  }
  updateProgressFromText();
  scheduleSyllableRender();
  scheduleDiffRender();
  saveNow();
  editor.focus();
}

/* ------------------------------- wiring ------------------------------- */

function init() {
  initSettingsControls();

  document.querySelectorAll(".track-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      selectedTrack = tab.dataset.track;
      const first = HERO_GRID[selectedTrack].find((h) => heroUnlocked(h));
      if (first) { selectedHeroId = first.id; selectedHeroSlot = first; }
      goalDirty = false;
      renderSetup();
    });
  });

  $("goalInput").addEventListener("input", () => { goalDirty = true; });
  $("fightForm").addEventListener("submit", (e) => { e.preventDefault(); startFight(); });

  $("setupDownload").addEventListener("click", downloadText);
  $("setupSettingsBtn").addEventListener("click", () => toggleDrawer("settingsDrawer"));
  $("settingsBtn").addEventListener("click", () => toggleDrawer("settingsDrawer"));
  $("playerBtn").addEventListener("click", () => toggleDrawer("playerDrawer"));
  document.querySelectorAll("[data-close-drawers]").forEach((b) => b.addEventListener("click", closeDrawers));

  $("pauseBtn").addEventListener("click", togglePause);

  $("focusBtn").addEventListener("click", toggleFocusMode);

  $("downloadBtn").addEventListener("click", downloadText);
  $("endDownloadBtn").addEventListener("click", downloadText);
  $("importBtn").addEventListener("click", () => { autoPause("while you pick a file"); $("importInput").click(); });
  $("importInput").addEventListener("change", (e) => {
    importTextFile(e.target.files && e.target.files[0]);
    e.target.value = "";
  });

  $("newMonsterBtn").addEventListener("click", () => abandonToSetup(false));
  $("newClearBtn").addEventListener("click", () => {
    if (window.confirm("Start a new monster with a blank page? Your current text will be lost (download it first if you want it).")) {
      abandonToSetup(true);
    }
  });
  $("endNewMonsterBtn").addEventListener("click", () => abandonToSetup(false));
  $("endKeepWritingBtn").addEventListener("click", () => {
    $("endOverlay").hidden = true;
    const s = session();
    if (s) { s.acknowledged = true; saveSoon(); }
    editor.focus();
  });

  $("copyTextBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(editor.value || state.text || "");
      toast("Text copied to clipboard.");
    } catch {
      editor.select();
      document.execCommand("copy");
      toast("Text copied to clipboard.");
    }
  });

  $("resetSaveBtn").addEventListener("click", () => {
    if (window.confirm("Erase ALL Fighter's Block progress (EXP, wins, settings and your saved text)? This cannot be undone.")) {
      wipe();
      window.location.reload();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeDrawers(); $("endOverlay").hidden = true; return; }
    if ($("fightView").hidden) return;
    const key = e.key.toLowerCase();
    // Ctrl+Alt+P / Alt+P pauses from anywhere, including inside the editor.
    if (e.altKey && key === "p") { e.preventDefault(); togglePause(); return; }
    // Ctrl+Alt+F / Alt+F toggles focus mode from anywhere.
    if (e.altKey && key === "f") { e.preventDefault(); toggleFocusMode(); return; }
    // Bare P / F also work, but only when you are not typing in a field.
    const ae = document.activeElement;
    const inField = !!ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT" || ae.isContentEditable);
    if (!inField && !e.ctrlKey && !e.metaKey && key === "p") togglePause();
    else if (!inField && !e.ctrlKey && !e.metaKey && key === "f") toggleFocusMode();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveNow();
    else { lastTypeAt = Date.now(); scheduleTick(); }
  });
  window.addEventListener("beforeunload", saveNow);

  applySettings();

  if (!storageAvailable()) {
    toast("Local storage looks unavailable — please keep a backup of your writing as you go.", 6000);
  }

  // Resume an in-progress fight exactly where it left off.
  if (state.session && state.session.heroId && state.session.monsterId) {
    const s = state.session;
    selectedHeroId = s.heroId;
    selectedMonsterId = s.monsterId;
    selectedTrack = (heroById(s.heroId) || {}).track || "prose";
    selectedHeroSlot = HERO_GRID[selectedTrack].find((h) => h.id === s.heroId) || selectedHeroSlot;
    selectedMonsterSlot = MONSTER_GRID.find((m) => m.id === s.monsterId) || selectedMonsterSlot;
    showFight();
  } else {
    renderSetup();
    if (!editor.value && state.text) editor.value = state.text;
  }
}

init();
