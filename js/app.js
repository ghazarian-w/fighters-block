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
  TRACKS, HEROES, HERO_GRID, MONSTER_GRID, THEMES, THEME_ORDER, BEHAVIOR_NOTES, BEHAVIOR_NOTES_FR, BEHAVIOR_NOTES_TYPE, BEHAVIOR_NOTES_TYPE_FR, GOAL_HINTS,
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

/* ------------------------------- language (EN / FR) ------------------------------- */

const savedLang = state.settings.lang;
const browserLang = (((navigator.languages && navigator.languages[0]) || navigator.language || "en") + "").toLowerCase();
let lang = savedLang === "fr" || savedLang === "en" ? savedLang : (browserLang.startsWith("fr") ? "fr" : "en");
const isFr = () => lang === "fr";
const L = (en, fr) => (isFr() ? fr : en);
function descOf(x) { return x ? (isFr() && x.descFr ? x.descFr : x.desc) : ""; }
function nameOf(x) { return x ? (isFr() && x.nameFr ? x.nameFr : x.name) : ""; }
function behaviorNote(b, mode) {
  if (mode === "type") return (isFr() ? BEHAVIOR_NOTES_TYPE_FR[b] : BEHAVIOR_NOTES_TYPE[b]) || "";
  return (isFr() ? BEHAVIOR_NOTES_FR[b] : BEHAVIOR_NOTES[b]) || "";
}
let selectedTrack = "prose";
let selectedHeroId = "red";
let selectedMonsterId = MONSTER_GRID[0].id;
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
let wiped = false; // after Erase: never save again (beforeunload would resurrect the old state)
let lastEditorValue = "";
let lastClockAt = null;
let setupImportName = "";

const editor = $("editor");

function saveSoon() {
  if (wiped) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(state), 250);
}
function saveNow() { if (wiped) return; clearTimeout(saveTimer); save(state); }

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
  const t = TRACKS.find((x) => x.id === track);
  return t ? (isFr() ? (t.labelFr || t.label) : t.label) : track;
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
  $("pauseBtn").innerHTML = `${paused ? L("Resume", "Reprendre") : L("Pause", "Pause")} <span class="kbd">Ctrl+Alt+P</span>`;
  $("pauseBtn").setAttribute("aria-pressed", String(paused));
}

function setPaused(v, announce = true) {
  paused = v;
  const s = session();
  if (s) { s.paused = v; saveSoon(); }
  updatePauseBtn();
  updateHud();
  if (announce && !document.hidden) toast(v ? L("Paused. The monster waits (uncharacteristically patient).", "Pause. Le monstre attend (incroyablement patient pour une fois).") : L("Fight on!", "Continuez le combat !"));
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
  const frReason = { "while the menu is open": "pendant que le menu est ouvert", "to save your text": "pour enregistrer votre texte" }[reason] || reason;
  toast(isFr() ? `Pause ${frReason} — appuyez sur Reprendre (Ctrl+Alt+P) pour revenir.` : `Paused ${reason} — press Resume (Ctrl+Alt+P) when you're back.`, 4200);
  return true;
}

function toggleFocusMode() {
  if ($("fightView").hidden) return;
  const on = document.body.classList.toggle("focus");
  $("focusBtn").setAttribute("aria-pressed", String(on));
  if (on) editor.focus();
  toast(on ? L("Focus mode: just the bars and numbers. Ctrl+Alt+F to restore the stage.", "Mode concentration : les barres et les chiffres seulement. Ctrl+Alt+F pour restaurer la scène.") : L("Focus mode off.", "Mode concentration désactivé."), 2200);
}

/* ------------------------------- settings ------------------------------- */

function resolvedThemeId() {
  const s = state.settings;
  if (THEMES[s.theme]) return s.theme; // explicit choice wins
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "6" : "1";
}

function themeOptions() {
  return THEME_ORDER.map((v) => ({ value: v, label: THEMES[v].label, labelFr: THEMES[v].labelFr }));
}

function applySettings() {
  const s = state.settings;
  const themeId = resolvedThemeId();
  const theme = THEMES[themeId];
  const root = document.documentElement.style;
  root.setProperty("--paper", theme.paper);
  root.setProperty("--ink", theme.ink);
  root.setProperty("--page", theme.page);
  document.body.style.backgroundColor = theme.page;
  document.body.classList.toggle("wide", !!s.wide);
  editor.style.fontFamily = s.font;
  editor.style.fontSize = s.size;
  const typeBackdrop = $("typeTarget");
  if (typeBackdrop) { typeBackdrop.style.fontFamily = s.font; typeBackdrop.style.fontSize = s.size; }
  $("stage").style.backgroundImage = `url('${theme.bg}')`;
  $("speedSelect").value = String(s.speedMul);
  $("attackSelect").value = String(s.attackMul);
  $("fontSelect").value = s.font;
  $("sizeSelect").value = s.size;
  $("themeSelect").value = String(themeId);
  $("wideSelect").value = s.wide ? "wide" : "narrow";
  $("loseDeleteToggle").checked = !!s.deleteTextOnLose;
}

function fillSelect(id, options) {
  const el = $(id);
  el.innerHTML = options.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(isFr() && o.labelFr ? o.labelFr : o.label)}</option>`).join("");
}

function applyLang() {
  document.documentElement.lang = lang;
  document.body.classList.toggle("fr", isFr());
  document.title = L("Fighter's Block!", "Fighter's Block !");
  document.querySelectorAll("[data-fr]").forEach((el) => {
    if (el.dataset.en === undefined) el.dataset.en = el.textContent;
    el.textContent = isFr() ? el.dataset.fr : el.dataset.en;
  });
  document.querySelectorAll("[data-fr-title]").forEach((el) => {
    if (el.dataset.enTitle === undefined) el.dataset.enTitle = el.title;
    el.title = isFr() ? el.dataset.frTitle : el.dataset.enTitle;
  });
  document.querySelectorAll("[data-fr-aria]").forEach((el) => {
    if (el.dataset.enAria === undefined) el.dataset.enAria = el.getAttribute("aria-label");
    el.setAttribute("aria-label", isFr() ? el.dataset.frAria : el.dataset.enAria);
  });
  document.querySelectorAll("[data-fr-href]").forEach((el) => {
    if (el.dataset.enHref === undefined) el.dataset.enHref = el.getAttribute("href");
    el.setAttribute("href", isFr() ? el.dataset.frHref : el.dataset.enHref);
  });
  const lt = $("langToggle");
  if (lt) lt.textContent = isFr() ? "🇬🇧 English" : "🇫🇷 Français";
}

function setLang(l) {
  lang = l === "fr" ? "fr" : "en";
  state.settings.lang = lang;
  saveSoon();
  applyLang();
  fillSelect("speedSelect", SPEED_OPTIONS);
  fillSelect("attackSelect", ATTACK_OPTIONS);
  fillSelect("fontSelect", FONT_OPTIONS);
  fillSelect("sizeSelect", SIZE_OPTIONS);
  fillSelect("themeSelect", themeOptions());
  applySettings();
  updatePauseBtn();
  if (!$("setupView").hidden) {
    renderSetup();
  } else {
    setEditorPlaceholder();
    updateHud();
    refreshModePanels();
    renderPlayerDrawer();
    const s = session();
    if (s && (s.phase === "won" || s.phase === "lost")) {
      $("endTitle").textContent = s.phase === "won" ? L("Victory!", "Victoire !") : L("Knocked out!", "K.O. !");
      $("endText").textContent = s.phase === "won"
        ? L("You already won this fight — your EXP is banked. Keep writing, download your text, or find a new monster.", "Vous avez déjà gagné ce combat — votre EXP est en banque. Continuez à écrire, téléchargez votre texte ou trouvez un nouveau monstre.")
        : L("This fight already ended with your hero knocked out. Your words are safe on the page.", "Ce combat s’est déjà terminé sur un K.O. Vos mots sont en sécurité sur la page.");
    }
  }
}

function initSettingsControls() {
  fillSelect("speedSelect", SPEED_OPTIONS);
  fillSelect("attackSelect", ATTACK_OPTIONS);
  fillSelect("fontSelect", FONT_OPTIONS);
  fillSelect("sizeSelect", SIZE_OPTIONS);
  fillSelect("themeSelect", themeOptions());

  const on = (id, fn) => $(id).addEventListener("change", (e) => { fn(e.target.value); saveSoon(); applySettings(); scheduleTick(); renderMonsterDetail(); });
  $("loseDeleteToggle").addEventListener("change", (e) => { state.settings.deleteTextOnLose = e.target.checked; saveSoon(); });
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
  const label = trackLabel(hero.track);
  return isFr()
    ? `Verrouillé : atteignez le niveau total ${label} de ${need} — montez le niveau d'un héros ${label} pour augmenter le total.`
    : `Locked: reach total ${label} level ${need} \u2014 level up any ${label} hero to raise the total.`;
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
      : (hero.locked ? `? (${L("locked", "verrouillé")})` : (isFr()
        ? `Héros verrouillé — se déverrouille au niveau total ${trackLabel(hero.track)} de ${need}`
        : `Locked hero \u2014 unlocks at total ${trackLabel(hero.track)} level ${need}`)));
    const img = document.createElement("img");
    img.src = unlocked ? hero.preview : "img/preview/0.png"; // obscured until unlocked
    img.alt = "";
    img.className = "pixelated";
    if (unlocked && hero.filter) img.style.filter = hero.filter;
    btn.appendChild(img);
    if (!unlocked && !hero.locked && need) {
      const badge = document.createElement("span");
      badge.className = "unlock-badge";
      badge.textContent = `${isFr() ? "Niv." : "Lv"} ${need}`;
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
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(descOf(hero))}</p>`;
    return;
  }
  if (!heroUnlocked(hero)) {
    const need = heroUnlockTotal(hero);
    const label = trackLabel(hero.track);
    box.innerHTML = isFr()
      ? `<h3>Héros verrouillé</h3>
    <div class="meta">Se déverrouille au niveau total ${escapeHtml(label)} de ${need}</div>
    <p class="unlock-progress">${escapeHtml(unlockProgressText(hero))}</p>
    <p>Chaque niveau gagné par un héros ${escapeHtml(label)} augmente votre total ${escapeHtml(label)} — répartissez l'amour, ou concentrez-le sur un favori. Les deux fonctionnent.</p>`
      : `<h3>Locked hero</h3>
    <div class="meta">Unlocks at total ${escapeHtml(label)} level ${need}</div>
    <p class="unlock-progress">${escapeHtml(unlockProgressText(hero))}</p>
    <p>Every level gained by any ${escapeHtml(label)} hero raises your ${escapeHtml(label)} total \u2014 spread the love, or pour it all into one favourite. Both work.</p>`;
    return;
  }
  const lvl = levelOf(hero.id);
  const exp = expOf(hero.id);
  const nextNeed = expForLevel(lvl + 1);
  box.innerHTML = isFr()
    ? `
    <h3>${escapeHtml(hero.name)} (Niveau ${lvl})</h3>
    <div class="meta">${exp} EXP \u00b7 prochain niveau à ${nextNeed} EXP</div>
    <p>${escapeHtml(descOf(hero))}</p>`
    : `
    <h3>${escapeHtml(hero.name)} (Level ${lvl})</h3>
    <div class="meta">${exp} EXP \u00b7 next level at ${nextNeed} EXP</div>
    <p>${escapeHtml(descOf(hero))}</p>`;
}

function effectiveMonsterStats(monster, mode) {
  const m = mode || session()?.mode || "words";
  if (m === "type") {
    // Typing deliberately ignores the monster speed/attack settings: the goal
    // pace itself is the difficulty dial there (see typeDamageScaleFor).
    // Callers displaying Typing damage use typePerHitDamage, not this raw value.
    return { interval: monster.interval || 1000, damage: monster.damage || 1 };
  }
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
    btn.setAttribute("aria-label", unlocked ? nameOf(monster) : `${nameOf(monster)} (${L("locked", "verrouillé")})`);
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
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(descOf(monster))}</p>`;
    return;
  }
  const heroModeNow = heroMode(heroById(selectedHeroId));
  const { interval, damage } = effectiveMonsterStats(monster, heroModeNow);
  const displayDamage = heroModeNow === "type"
    ? typePerHitDamage(monster, typingGoalForDisplay(), editor.value || state.text || "").toFixed(1)
    : damage;
  let lockNote = "";
  if (heroModeNow === "edit") {
    lockNote += `<p class="unlock-progress">${L("Cold text: in this Editing fight the monster attacks half as often.", "Texte froid : dans ce combat d'édition, le monstre attaque deux fois moins souvent.")}</p>`;
  }
  if (!monsterUnlocked(monster)) {
    lockNote = isFr()
      ? `<p class="unlock-progress">Gagnez ${monster.winsToUnlock} combat${monster.winsToUnlock === 1 ? "" : "s"} pour affronter ce monstre (${state.wins} gagné${state.wins === 1 ? "" : "s"} pour l'instant).</p>`
      : `<p class="unlock-progress">Win ${monster.winsToUnlock} fight${monster.winsToUnlock === 1 ? "" : "s"} to face this monster (${state.wins} won so far).</p>`;
  }
  if (heroModeNow === "type") {
    lockNote += `<p class="unlock-progress">${L("Typing fights scale monster damage to your goal pace: at goal pace, your word heals roughly cancel its damage. Monster speed/attack settings don't apply here — the goal sets the difficulty.", "En dactylographie, les dégâts du monstre s’ajustent à votre allure cible : à cette allure, vos soins par mot compensent environ ses dégâts. Les réglages de vitesse/attaque du monstre ne s’appliquent pas ici : c’est l’objectif qui fixe la difficulté.")}</p>`;
  }
  box.innerHTML = isFr()
    ? `
    <h3>${escapeHtml(nameOf(monster))}</h3>
    <div class="meta">Attaque toutes les ${(interval / 1000).toFixed(1)}s · ${displayDamage} dégâts · ${escapeHtml(behaviorNote(monster.behavior, heroModeNow))}</div>
    <p>${escapeHtml(descOf(monster))}</p>${lockNote}`
    : `
    <h3>${escapeHtml(nameOf(monster))}</h3>
    <div class="meta">Attacks every ${(interval / 1000).toFixed(1)}s · ${displayDamage} damage · ${escapeHtml(behaviorNote(monster.behavior, heroModeNow))}</div>
    <p>${escapeHtml(descOf(monster))}</p>${lockNote}`;
}

function syncGoalHint() {
  const hero = heroById(selectedHeroId);
  const mode = heroMode(hero);
  const hint = GOAL_HINTS[mode];
  $("goalUnit").textContent = isFr() ? (hint.labelFr || hint.label) : hint.label;
  $("goalVerb").textContent = mode === "type"
    ? L("Maintain", "Maintenez")
    : L("Reach", "Atteignez");
  $("goalSuffix").textContent = mode === "type"
    ? "."
    : L("before the monster knocks you out.", "avant que le monstre ne vous mette K.O.");
  $("goalHint").textContent =
    mode === "edit" ? L("Tip: paste or import the draft you want to rework first — Fight! takes it as the original.", "Astuce : collez ou importez le brouillon à retravailler d'abord — Fight ! le prend comme original.")
    : mode === "haiku" ? L("Tip: only lines that make a true 5-7-5 haiku count. Correct syllables by hand in the counter.", "Astuce : seuls les vers qui forment un vrai haïku 5-7-5 comptent. Corrigez les syllabes à la main dans le compteur.")
    : mode === "type" ? L("Tip: import or paste the text to type first, then Fight! Maintain your WPM average at the goal \u2014 curly punctuation variants count as straight.", "Astuce : importez ou collez d\u2019abord le texte \u00e0 taper, puis Combattre ! Maintenez votre moyenne en WPM \u00e0 l\u2019objectif \u2014 les variantes courbes de ponctuation comptent comme droites.")
    : "";
  const input = $("goalInput");
  if (!goalDirty) input.value = hint.suggested;
  input.max = mode === "lines" ? 10000 : mode === "haiku" ? 1000 : mode === "type" ? 250 : 100000;
}

function syncSetupImportPanel() {
  const panel = $("setupImportPanel");
  if (!panel) return;
  const show = selectedTrack === "typing" || selectedTrack === "editing";
  panel.hidden = !show;
  if (!show) return;
  const isType = selectedTrack === "typing";
  $("setupImportBtn").textContent = isType
    ? L("Import the text to type", "Importer le texte à taper")
    : L("Import the draft to rework", "Importer le brouillon à retravailler");
  const rawText = editor.value || state.text || "";
  const text = isType ? rawText.replace(/\s+$/, "") : rawText;
  const status = $("setupImportStatus");
  if (!text.trim()) {
    status.textContent = isType
      ? L("No text yet — import a .txt/.md file or paste from clipboard, then pick a goal and Fight!", "Aucun texte pour l’instant — importez un fichier .txt/.md ou collez depuis le presse-papiers, puis choisissez un objectif et Combattre !")
      : L("No draft yet — import a .txt/.md file or paste from clipboard, then pick a goal and Fight!", "Aucun brouillon pour l’instant — importez un fichier .txt/.md ou collez depuis le presse-papiers, puis choisissez un objectif et Combattre !");
    return;
  }
  const name = setupImportName === "__clipboard__"
    ? L(" from clipboard", " depuis le presse-papiers")
    : setupImportName ? ` “${setupImportName}”` : "";
  status.textContent = isFr()
    ? `${isType ? "Texte prêt" : "Brouillon prêt"}${name} : ${countWords(text)} mot(s), ${text.length} caractère(s). ${isType ? "Combattre ! vous demandera de le taper exactement." : "Combattre ! le prendra comme original à retravailler."}`
    : `${isType ? "Text ready" : "Draft ready"}${name}: ${countWords(text)} word(s), ${text.length} character(s). ${isType ? "Fight! will ask you to type it exactly." : "Fight! will take it as the original to rework."}`;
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
  $("trackBlurb").textContent = track
    ? (isFr()
      ? `${track.blurbFr || track.blurb}\nNiveau total ${trackLabel(track.id)} : ${totalLevelOf(track.id)}.`
      : `${track.blurb}\nTotal ${track.label} level: ${totalLevelOf(track.id)}.`)
    : "";
  renderHeroGrid();
  renderHeroDetail();
  renderMonsterGrid();
  renderMonsterDetail();
  syncGoalHint();
  syncSetupImportPanel();
  syncFightBtn();
  const resume = $("resumeNote");
  resume.hidden = true;
}

/* ------------------------------- fight engine ------------------------------- */

function session() { return state.session; }

function baselineCountFor(text, mode) {
  if (mode === "words" || mode === "edit" || mode === "type") return countWords(text);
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

// Typing-mode character equivalences: copy-pasted texts and different keyboard
// layouts/IMEs produce curly quotes, dash variants, NBSPs, etc. Typing the
// straight equivalent must count as correct instead of blocking progress.
const TYPE_APOSTROPHES = "'\u2019\u2018`\u00B4\u02BC\u02BB\u2032\u02B9";
const TYPE_DOUBLE_QUOTES = "\"\u201C\u201D\u201E\u00AB\u00BB\u2033\uFF02";
const TYPE_DASHES = "-\u2010\u2011\u2013\u2014\u2015\u2212\uFF0D\uFE63";
const TYPE_SPACES = " \t\u00A0\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u202F\u205F\u3000";
function typeCharKey(ch) {
  if (!ch) return "";
  if (TYPE_APOSTROPHES.includes(ch)) return "'";
  if (TYPE_DOUBLE_QUOTES.includes(ch)) return "\"";
  if (TYPE_DASHES.includes(ch)) return "-";
  if (TYPE_SPACES.includes(ch)) return " ";
  return ch;
}
function typeCharsMatch(a, b) {
  return a === b || typeCharKey(a) === typeCharKey(b);
}
function typeEllipsisLenAt(str, i) {
  if (str.startsWith("...", i)) return 3;
  if (str[i] === "\u2026") return 1;
  return 0;
}
function typeAlignPrefix(val, target) {
  let ti = 0, tj = 0;
  while (ti < val.length && tj < target.length) {
    const tEll = typeEllipsisLenAt(target, tj), vEll = typeEllipsisLenAt(val, ti);
    if (tEll && vEll && tEll !== vEll) { tj += tEll; ti += vEll; continue; }
    if (!typeCharsMatch(val[ti], target[tj])) break;
    ti++; tj++;
  }
  return { typed: ti, target: tj };
}
function typeTypedToTargetPos(val, target, typedPos) {
  let ti = 0, tj = 0;
  const limit = Math.min(typedPos, val.length);
  while (ti < limit && tj < target.length) {
    const tEll = typeEllipsisLenAt(target, tj), vEll = typeEllipsisLenAt(val, ti);
    if (tEll && vEll && tEll !== vEll && ti + vEll <= limit) { tj += tEll; ti += vEll; continue; }
    ti++; tj++;
  }
  return tj;
}

function updateProgressFromText() {
  const s = session();
  if (!s) return;
  if (s.mode === "type") {
    pumpClock(Date.now());
    const target = s.baseline || "";
    const val = editor.value;
    const c = typeAlignPrefix(val, target).target;
    const prevNow = s.correctNow || 0;
    s.correctNow = c;
    if (c > prevNow && !s.clockStarted) { s.clockStarted = true; lastClockAt = Date.now(); }
    const prevProgress = s.progress || 0;
    const nextProgress = Math.max(prevProgress, c); // monster HP never goes back up
    let completedWords = 0;
    for (let p = prevProgress + 1; p <= nextProgress; p++) {
      if (!/\s/.test(target[p - 1]) && (p === target.length || /\s/.test(target[p]))) completedWords++;
    }
    s.progress = nextProgress;
    if (completedWords > 0) heal(completedWords * 2); // Typing heals only on finished words
    if (s.phase === "fighting" && target.length > 0 && c >= target.length) {
      winFight(); // finishing always wins; EXP scales to your actual average WPM
    }
    updateHud();
    renderTypePanel();
    renderTypeTarget();
    return;
  }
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
  const monsterTotal = s.mode === "type" ? (s.textLength || 1) : s.goal;
  const monsterHp = Math.max(0, monsterTotal - (s.progress || 0));
  const mFrac = monsterTotal > 0 ? monsterHp / monsterTotal : 0;
  const hFrac = clamp((s.heroHp || 0) / 100, 0, 1);
  $("hudMonsterName").textContent = monster ? nameOf(monster) : L("Monster", "Monstre");
  $("hudMonsterHp").textContent = monsterHp;
  $("hudMonsterTotal").textContent = monsterTotal;
  $("hudHeroName").textContent = hero ? hero.name : L("Fighter", "Combattant");
  $("hudHeroHp").textContent = Math.max(0, Math.round(s.heroHp || 0));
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
  let ms = (monster.interval || 1000) * (s.mode === "type" ? 1 : parseFloat(state.settings.speedMul || "1")); // Typing ignores monster-speed setting
  if (s.mode === "edit") ms *= MONSTER_EDIT_INTERVAL_MULT; // cold text slows the monster
  if (monster.behavior === "enrage") {
    const total = s.mode === "type" ? (s.textLength || 1) : s.goal;
    const frac = total > 0 ? Math.max(0, total - (s.progress || 0)) / total : 0;
    ms *= s.mode === "type" ? 0.55 + 0.45 * frac : 0.25 + 0.75 * frac; // Typing: gentler ramp (max ~1.8x DPS)
  }
  return Math.max(60, ms);
}

function scheduleTick() {
  clearTimeout(tickTimer);
  tickTimer = setTimeout(onMonsterTick, effectiveIntervalMs());
}

function onMonsterTick() {
  const s = session();
  pumpClock(Date.now());
  if (!s || s.phase !== "fighting" || paused || document.hidden) {
    scheduleTick();
    return;
  }
  if (s.mode === "type") {
    renderTypePanel();
    saveSoon();
    // No instant "too slow" boot: being under pace just means the monster keeps
    // landing its (pace-scaled) hits below — HP is the punishment, as everywhere else.
  }
  const monster = monsterById(s.monsterId);
  if (!monster) return;
  const now = Date.now();
  const idleMs = now - lastTypeAt;
  let dmg = monster.damage || 1;
  let strike = true;

  if (s.mode === "type") {
    // Typing fights are about pace, not pauses: idle time is ignored.
    const belowPace = !s.clockStarted || typeWpmRounded(s) < s.goal;
    switch (monster.behavior) {
      case "pauseWhileTyping":
        strike = belowPace; // only lands hits while your average WPM is under target
        break;
      case "idleStrikes":
        strike = true;
        if (belowPace) dmg *= 2; // creeps in harder while you're under target pace
        break;
      case "enrage":
      case "steady":
      default:
        strike = true;
    }
  } else {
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
  }
  if (strike) {
    const amount = s.mode === "type"
      ? Math.max(0.01, dmg * typeDamageScale(s, monster)) // Typing ignores monster-attack setting
      : Math.max(1, Math.round(dmg * parseFloat(state.settings.attackMul || "1")));
    dealDamage(amount, monster);
  }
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
  const expPerUnit = GOAL_HINTS[s.mode]?.expPerUnit || 1;
  const expGain = s.mode === "type"
    ? Math.max(1, Math.min(s.goal, typeWpmRounded(s))) * expPerUnit
    : s.goal * expPerUnit;
  state.fighters[s.heroId].exp += expGain;
  state.wins += 1;

  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  $("endTitle").textContent = L("Victory!", "Victoire !");
  $("endText").textContent = isFr()
    ? `${hero ? hero.name : "Votre héros"} a vaincu ${monster ? nameOf(monster) : "le monstre"} ! +${expGain} EXP (maintenant niveau ${levelOf(s.heroId)}). Le monstre n'a jamais été le vrai blocage, si ?`
    : `${hero ? hero.name : "Your hero"} defeated ${monster ? nameOf(monster) : "the monster"}! ` +
      `+${expGain} EXP (now Level ${levelOf(s.heroId)}). The monster was never the real blocker, was it?`;
  showEndOverlaySoon();
  const unlockMsgs = newlyUnlockedHeroes(unlockedBefore).map((h) => isFr() ? `${h.name} a rejoint le combat ! (niveau total ${trackLabel(h.track)} atteint.)` : `${h.name} joined the fight! (${trackLabel(h.track)} total level reached.)`);
  saveNow();
  updateHud();
  setTimeout(() => {
    toast(`${L("Victory!", "Victoire !")} +${expGain} EXP`);
    unlockMsgs.forEach((m, i) => setTimeout(() => toast(m, 4200), 1400 * (i + 1)));
  }, 350);
}

function loseFight(reason = "hp") {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  s.phase = "lost";
  const burn = !!state.settings.deleteTextOnLose; // opt-in punitive setting
  if (burn) {
    editor.value = "";
    state.text = "";
    s.baseline = "";
    s.baselineCount = 0;
    s.syllableOverrides = {};
  }
  $("endTitle").textContent = L("Knocked out!", "K.O. !");
  if (burn) {
    $("endText").textContent = isFr()
      ? "Votre héros est à terre — et votre texte a disparu avec lui. Page blanche, copie sauvegardée effacée : vous avez demandé des enjeux, et les enjeux ont encaissé. Respirez. Puis réécrivez-le, en mieux."
      : "Your hero is down \u2014 and your writing is gone with it. Blank page, saved copy erased: you asked for stakes, and the stakes collected. Breathe. Then write it again, better.";
  } else {
    $("endText").textContent = isFr()
      ? "Votre héros est à terre — mais vos mots sont toujours sur la page, et c’est ça qui compte. Téléchargez votre texte, reprenez votre souffle, et choisissez un monstre plus lent la prochaine fois."
      : "Your hero is down \u2014 but your words are still on the page, and that's the part that counts. " +
        "Download your text, catch your breath, and pick a slower monster next time.";
  }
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
    ? L("Each valid 5-7-5 stanza deals one hit. Estimates can be wrong — type the true count for a line and press Enter.", "Chaque stance 5-7-5 valide inflige un coup. Les estimations peuvent être fausses — tapez le vrai nombre pour un vers et appuyez sur Entrée.")
    : L("Damage counts lines. Type a true syllable count for any line to pin it (estimates are a heuristic).", "Les dégâts comptent les vers. Tapez le vrai nombre de syllabes d’un vers pour le figer (les estimations restent approximatives).");

  if (lines.length === 0) {
    list.innerHTML = `<p class="note">${L("No lines yet. Press Enter to start a new line.", "Aucun vers pour l’instant. Appuyez sur Entrée pour commencer un nouveau vers.")}</p>`;
    return;
  }

  const row = (line, target) => {
    const cls = target == null ? "" : line.syllables === target ? "" : " bad";
    const tag = line.manual ? `<span class="manual-tag">${L("manual", "manuel")}</span>` : "";
    return `<div class="syl-line">
      <span class="syl-text" title="${escapeHtml(line.text)}">${escapeHtml(line.text.trim())}</span>
      ${tag}
      <span class="syl-count${cls}">${line.syllables}syl</span>
      <input type="number" min="0" max="40" inputmode="numeric"
        data-line-index="${line.index}"
        value="${line.manual ? line.syllables : ""}"
        placeholder="${line.estimated}" aria-label="${L("Syllable count for line:", "Nombre de syllabes pour la ligne :")} ${escapeHtml(line.text.trim())}">
    </div>`;
  };

  let html = "";
  if (s.mode === "haiku") {
    const { stanzas, partial } = haikuProgress(editor.value, s.syllableOverrides || {});
    stanzas.forEach((st, i) => {
      html += `<div class="stanza-head">${L("Haiku", "Haïku")} ${i + 1} — ${st.counts.join(" · ")}
        <span class="${st.valid ? "ok" : "nope"}">${st.valid ? L("✓ counts!", "✓ compte !") : L("✗ needs 5-7-5", "✗ il faut 5-7-5")}</span></div>`;
      st.lines.forEach((l, j) => { html += row(l, HAIKU_PATTERN[j]); });
    });
    if (partial.length) {
      html += `<div class="stanza-head">${L("Next haiku…", "Haïku suivant…")}</div>`;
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
  $("diffChurn").textContent = diff.tooLarge ? "" : isFr() ? `(${diff.churn} changement${diff.churn === 1 ? "" : "s"})` : `(${diff.churn} change${diff.churn === 1 ? "" : "s"})`;
  if (diff.tooLarge) {
    $("diffContent").innerHTML = `<em>${L("Diff preview paused for very large texts — keep writing, your changes still count.", "Aperçu des changements en pause pour très grands textes — continuez à écrire, vos changements comptent toujours.")}</em>`;
    return;
  }
  $("diffContent").innerHTML = diff.ops.map((op) => {
    const t = escapeHtml(op.text);
    return op.type === "add" ? `<ins>${t}</ins>` : op.type === "del" ? `<del>${t}</del>` : t;
  }).join("");
}

function pumpClock(now) {
  if (lastClockAt == null) { lastClockAt = now; return; }
  const s = session();
  if (s && s.mode === "type" && s.phase === "fighting" && s.clockStarted && !paused && !document.hidden) {
    s.activeMs = (s.activeMs || 0) + (now - lastClockAt);
  }
  lastClockAt = now;
}

function typeWpm(s) {
  const mins = (s.activeMs || 0) / 60000;
  return mins > 0 ? ((s.correctNow || 0) / 5) / mins : 0;
}
function typeWpmRounded(s) {
  // The meter displays whole WPM, so goal checks use the same rounded value:
  // a displayed "20 WPM" against a 20 target must never read as "too slow".
  return Math.round(typeWpm(s));
}
function typeHealPerSecondAtGoal(goal, targetText) {
  // Expected HP/second from word heals (+2 HP per finished word) if the player
  // types exactly at the goal WPM, given this text's average word length.
  const text = targetText || "";
  const words = Math.max(1, countWords(text));
  const avgCharsPerWord = text ? Math.max(1, text.length / words) : 6;
  const wordsPerSecond = (goal * 5 / 60) / avgCharsPerWord;
  return 2 * wordsPerSecond;
}
function typeDamageScaleFor(monster, goal, targetText) {
  // Scales a monster's base DPS so that, at the goal pace, HP healed per second
  // roughly cancels damage taken (times the monster's toughness factor).
  // Text length then changes fight duration, not who wins: sustained pace does.
  // The monster speed/attack settings are deliberately NOT folded in: applying
  // them would move the break-even pace off the labelled goal (at Hulk x3 plus
  // Turret x4, "maintain 40 WPM" would secretly demand ~480 WPM), and cancelling
  // them out — the alternative — would leave two dead dials. In Typing the goal
  // itself is the difficulty dial, so it is the only one that counts.
  const baseDps = ((monster.damage || 1) / Math.max(0.001, (monster.interval || 1000) / 1000));
  return (typeHealPerSecondAtGoal(goal, targetText) / Math.max(0.001, baseDps)) * (monster.typeScale || 1);
}
function typingGoalForDisplay() {
  // The goal input can still hold another track's value while switching tracks;
  // fall back to the Typing suggestion outside the Typing range.
  const g = parseInt($("goalInput").value, 10);
  return Number.isFinite(g) && g >= 1 && g <= 250 ? g : (GOAL_HINTS.type.suggested || 40);
}
function typeDamageScale(s, monster) {
  return typeDamageScaleFor(monster, s.goal, s.baseline || "");
}
function typePerHitDamage(monster, goal, targetText) {
  return (monster.damage || 1) * typeDamageScaleFor(monster, goal, targetText);
}
function typeCpm(s) {
  const mins = (s.activeMs || 0) / 60000;
  return mins > 0 ? (s.correctNow || 0) / mins : 0;
}

function renderTypePanel() {
  const s = session();
  if (!s || s.mode !== "type") return;
  pumpClock(Date.now());
  const wpm = typeWpm(s), cpm = typeCpm(s);
  const totalKeys = (s.keyCorrect || 0) + (s.keyWrong || 0);
  const acc = totalKeys ? Math.round(100 * (s.keyCorrect || 0) / totalKeys) : 100;
  const secs = Math.floor((s.activeMs || 0) / 1000);
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, "0");
  const paceOk = Math.round(wpm) >= s.goal;
  $("typeStats").innerHTML = isFr()
    ? `<p><strong>Objectif :</strong> ${s.goal} mots/min</p>
       <p class="type-wpm ${paceOk ? "pace-ok" : "pace-bad"}">${Math.round(wpm)} WPM <span>(moyenne)</span></p>
       <p>Caractères/min : ${cpm.toFixed(0)}</p>
       <p>Précision : ${acc} %</p>
       <p>Erreurs : ${s.keyWrong || 0} · Corrections : ${s.corrections || 0}</p>
       <p>Progression : ${s.correctNow || 0} / ${(s.baseline || "").length} caractères</p>
       <p>Temps : ${mm}:${ss}</p>`
    : `<p><strong>Target:</strong> ${s.goal} wpm</p>
       <p class="type-wpm ${paceOk ? "pace-ok" : "pace-bad"}">${Math.round(wpm)} WPM <span>(average)</span></p>
       <p>Characters/min: ${cpm.toFixed(0)}</p>
       <p>Accuracy: ${acc}%</p>
       <p>Errors: ${s.keyWrong || 0} · Corrections: ${s.corrections || 0}</p>
       <p>Progress: ${s.correctNow || 0} / ${(s.baseline || "").length} chars</p>
       <p>Time: ${mm}:${ss}</p>`;
}

function syncTypeBackdropScroll() {
  const backdrop = $("typeTarget");
  if (!backdrop) return;
  backdrop.scrollTop = editor.scrollTop;
  backdrop.scrollLeft = editor.scrollLeft;
}

function renderTypeTarget() {
  const s = session();
  if (!s || s.mode !== "type") return;
  const target = s.baseline || "";
  const val = editor.value;
  const c = s.correctNow || 0;
  const show = target.slice(0, 3000);
  const typedTargetPos = typeTypedToTargetPos(val, target, val.length);
  let html = "";
  for (let i = 0; i < show.length; i++) {
    const ch = escapeHtml(show[i]);
    if (i < c) html += `<span class="t-ok">${ch}</span>`;
    else if (i < typedTargetPos) html += `<span class="t-miss">${ch}</span>`;
    else if (i === c) html += `<span class="t-cur">${ch}</span>`;
    else html += `<span class="t-todo">${ch}</span>`;
  }
  if (target.length > show.length) html += `<span class="t-more">…</span>`;
  const aligned = typeAlignPrefix(val, target);
  if (aligned.target >= target.length && aligned.typed < val.length) html += `<span class="t-extra">${escapeHtml(val.slice(aligned.typed, aligned.typed + 1000))}</span>`;
  $("typeTargetText").innerHTML = html;
  syncTypeBackdropScroll();
}

function refreshModePanels() {
  const s = session();
  const isSyllable = !!s && (s.mode === "lines" || s.mode === "haiku");
  $("syllablePanel").hidden = !isSyllable;
  $("diffView").hidden = !(s && s.mode === "edit");
  const isType = !!s && s.mode === "type";
  document.body.classList.toggle("type-mode", isType);
  editor.spellcheck = !isType;
  $("typePanel").hidden = !isType;
  $("typeTarget").hidden = !isType;
  if (isSyllable) renderSyllablePanel();
  if (isType) { renderTypePanel(); renderTypeTarget(); }
}

/* ------------------------------- view switching ------------------------------- */

function showSetup() {
  document.body.classList.remove("type-mode");
  editor.spellcheck = true;
  $("setupView").hidden = false;
  $("fightView").hidden = true;
  document.body.classList.remove("fighting");
  document.body.classList.remove("focus");
  clearTimeout(tickTimer);
  renderSetup();
}

function setEditorPlaceholder() {
  const s = session();
  if (!s) return;
  const placeholders = isFr() ? {
    words: "Bonjour, aventurier ! Continuez à écrire pour blesser le monstre — mettez la pause à tout moment depuis la barre d'outils ci-dessus.",
    lines: "Écrivez un vers, appuyez sur Entrée, écrivez-en un autre. Chaque vers frappe le monstre.",
    haiku: "Cinq syllabes, puis sept, puis cinq. Trois vers véritables = un coup. Le compteur de syllabes est sur le côté.",
    edit: "Retravaillez votre texte ici. Les ajouts brillent en vert et les suppressions en rouge dans la vue des changements ci-dessous.",
    type: "Tapez le texte pâle exactement, aussi vite que possible. Terminer un mot soigne +2 PV ; une erreur fait disparaître la lettre jusqu’à la correction. Le collage est désactivé.",
  } : {
    words: "Hello, adventurer! Keep writing to hurt the monster — pause it any time from the toolbar above.",
    lines: "Write a line, press Enter, write another. Every line hits the monster.",
    haiku: "Five syllables, then seven, then five. Three true lines = one hit. The syllable counter is on the side.",
    edit: "Rework your text here. Additions glow green and deletions red in the changes view below.",
    type: "Type the pale text exactly, as fast as you can. Finishing a word heals +2 HP; a mistake makes that letter vanish until you backspace. Paste is disabled.",
  };
  editor.placeholder = placeholders[s.mode] || placeholders.words;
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
  setEditorPlaceholder();
  lastEditorValue = editor.value;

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
    $("endTitle").textContent = s.phase === "won" ? L("Victory!", "Victoire !") : L("Knocked out!", "K.O. !");
    $("endText").textContent = s.phase === "won"
      ? L("You already won this fight — your EXP is banked. Keep writing, download your text, or find a new monster.", "Vous avez déjà gagné ce combat — votre EXP est en banque. Continuez à écrire, téléchargez votre texte ou trouvez un nouveau monstre.")
      : L("This fight already ended with your hero knocked out. Your words are safe on the page.", "Ce combat s’est déjà terminé sur un K.O. Vos mots sont en sécurité sur la page.");
    if (!s.acknowledged) $("endOverlay").hidden = false;
  }
  editor.focus();
}

/* ------------------------------- starting / ending fights ------------------------------- */

function startFight() {
  const hero = heroById(selectedHeroId);
  const monster = monsterById(selectedMonsterId);
  if (!hero || !heroUnlocked(hero)) { toast(L("That hero is still locked.", "Ce héros est encore verrouillé.")); return; }
  if (!monster || !monsterUnlocked(monster)) { toast(L("That monster is still locked.", "Ce monstre est encore verrouillé.")); return; }
  const mode = heroMode(hero);
  const hint = GOAL_HINTS[mode];
  const goal = parseInt($("goalInput").value, 10);
  const max = mode === "lines" ? 10000 : mode === "haiku" ? 1000 : mode === "type" ? 250 : 100000;
  if (!Number.isFinite(goal) || goal < 1 || goal > max) {
    const unitLabel = isFr() ? (hint.labelFr || hint.label) : hint.label;
    toast(isFr() ? `Entrez un objectif entre 1 et ${max} ${unitLabel}.` : `Enter a goal between 1 and ${max} ${unitLabel}.`);
    $("goalInput").focus();
    return;
  }
  const text = editor.value || state.text || "";
  const typeTarget = mode === "type" ? text.replace(/\s+$/, "") : "";
  if (mode === "type" && !typeTarget.trim()) {
    toast(L("Paste or import the text to type first — then Fight!", "Collez ou importez d’abord le texte à taper — puis Combattre !"));
    return;
  }
  state.session = {
    heroId: hero.id,
    monsterId: monster.id,
    mode,
    goal,
    baseline: mode === "edit" ? text : typeTarget,
    baselineCount: baselineCountFor(text, mode),
    textLength: typeTarget.length,
    activeMs: 0, clockStarted: false, correctNow: 0,
    keyCorrect: 0, keyWrong: 0, corrections: 0,
    progress: 0,
    heroHp: 100,
    phase: "fighting",
    paused: false,
    acknowledged: false,
    syllableOverrides: {},
  };
  state.text = mode === "type" ? "" : text; // typing starts from a blank page
  // The setup screen shares the fight editor's text; keep them in sync.
  saveNow();
  showFight();
  saveSoon();
}

function abandonToSetup(clearText) {
  state.session = null;
  setupImportName = "";
  if (clearText) { state.text = ""; editor.value = ""; }
  else state.text = editor.value;
  paused = false;
  $("endOverlay").hidden = true;
  closeDrawers();
  saveNow();
  showSetup();
  // Re-sync selections to the last-used track for a smooth next fight.
  if (state.text) toast(L("Kept your writing. Pick a hero and monster, then Fight! again.", "Votre texte est conservé. Choisissez un héros et un monstre, puis Fight ! à nouveau."));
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
  const s0 = session();
  const inputType = e.inputType || "";
  if (s0 && s0.mode === "type" && s0.phase === "fighting") {
    const prev = lastEditorValue;
    const grew = editor.value.length - prev.length;
    const isPaste = inputType === "insertFromPaste" || inputType === "insertFromDrop" || grew > 1;
    if (isPaste) {
      editor.value = prev;
      state.text = editor.value;
      toast(L("Paste disabled — type it yourself!", "Coller est désactivé — tapez-le vous-même !"));
      return;
    }
    if (inputType.startsWith("delete")) {
      s0.corrections = (s0.corrections || 0) + 1;
    } else if (inputType.startsWith("insert")) {
      const inserted = e.data || editor.value.slice(prev.length);
      let pos = editor.selectionStart - inserted.length;
      if (!(pos >= 0)) pos = prev.length;
      const baseText = s0.baseline || "";
      const gainedGround = typeAlignPrefix(editor.value, baseText).target > typeAlignPrefix(prev, baseText).target;
      for (let j = 0; j < inserted.length; j++) {
        if (gainedGround) {
          s0.keyCorrect = (s0.keyCorrect || 0) + 1;
        } else {
          const tp = typeTypedToTargetPos(editor.value, baseText, pos + j);
          if (typeCharsMatch(inserted[j], baseText[tp])) s0.keyCorrect = (s0.keyCorrect || 0) + 1;
          else s0.keyWrong = (s0.keyWrong || 0) + 1;
        }
      }
    }
    lastTypeAt = Date.now();
    pumpClock(Date.now());
  } else {
    const isInsert = inputType.startsWith("insert") || inputType === "";
    if (isInsert) {
      lastTypeAt = Date.now();
      heal(1);
    } else if (inputType.startsWith("history")) {
      lastTypeAt = Date.now();
    }
  }
  lastEditorValue = editor.value;
  state.text = editor.value;
  updateProgressFromText();
  scheduleSyllableRender();
  scheduleDiffRender();
  saveSoon();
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
    html += isFr()
      ? `<p><strong>${escapeHtml(hero.name)}</strong> — Niveau ${lvl}<br>${exp} EXP (prochain niveau à ${expForLevel(lvl + 1)} EXP)</p>`
      : `<p><strong>${escapeHtml(hero.name)}</strong> — Level ${lvl}<br>${exp} EXP (next level at ${expForLevel(lvl + 1)} EXP)</p>`;
    for (const t of TRACKS) {
      const total = totalLevelOf(t.id);
      const tLabel = trackLabel(t.id);
      const next = HEROES.filter((h) => h.track === t.id && !heroUnlocked(h))
        .sort((a, b) => heroUnlockTotal(a) - heroUnlockTotal(b))[0];
      html += next
        ? (isFr()
          ? `<p><strong>total ${escapeHtml(tLabel)} : ${total}</strong> — le prochain héros se déverrouille au niveau total ${heroUnlockTotal(next)} (encore ${Math.max(0, heroUnlockTotal(next) - total)}). Continuez à monter le niveau de vos héros ${escapeHtml(tLabel)}.</p>`
          : `<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 next hero unlocks at total level ${heroUnlockTotal(next)} (${Math.max(0, heroUnlockTotal(next) - total)} to go). Keep levelling any ${escapeHtml(t.label)} heroes.</p>`)
        : (isFr()
          ? `<p><strong>total ${escapeHtml(tLabel)} : ${total}</strong> — tous les héros ${escapeHtml(tLabel)} sont éveillés et prêts. \u2713</p>`
          : `<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 every ${escapeHtml(t.label)} hero is awake and ready. \u2713</p>`);
    }
  }
  html += isFr() ? `<p>Combats gagnés : <strong>${state.wins}</strong>` : `<p>Fights won: <strong>${state.wins}</strong>`;
  if (monster && !monster.locked) {
    const modeNow = s ? s.mode : heroMode(hero);
    const { interval, damage } = effectiveMonsterStats(monster, modeNow);
    const shownDamage = modeNow === "type"
      ? typePerHitDamage(monster, s ? s.goal : typingGoalForDisplay(), s ? (s.baseline || "") : (editor.value || state.text || "")).toFixed(1)
      : damage;
    html += isFr()
      ? `<br>Face à : <strong>${escapeHtml(nameOf(monster))}</strong> — toutes les ${(interval / 1000).toFixed(1)}s, ${shownDamage} dégâts`
      : `<br>Facing: <strong>${escapeHtml(nameOf(monster))}</strong> — every ${(interval / 1000).toFixed(1)}s, ${shownDamage} damage`;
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
  toast(wasPaused
    ? (isFr() ? `Texte enregistré sous ${name}. Combat en pause — Reprendre avec Ctrl+Alt+P.` : `Saved your text as ${name}. Fight paused — Resume with Ctrl+Alt+P.`)
    : (isFr() ? "Texte enregistré sous " + name : "Saved your text as " + name));
}

async function copyContactEmail() {
  const email = "neutral@lvswgh.be";
  const done = () => toast(isFr() ? `Adresse email copiée : ${email}` : `Email address copied: ${email}`);
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") throw new Error("no clipboard API");
    await navigator.clipboard.writeText(email);
    done();
    return;
  } catch { /* fall through to the legacy copy path */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = email;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) throw new Error("copy failed");
    done();
  } catch {
    toast(isFr() ? `Copiez cette adresse email : ${email}` : `Copy this email address: ${email}`, 6000);
  }
}

async function importTextFile(file, options = {}) {
  if (!file) return;
  try {
    const text = await file.text();
    applyImportedText(text, { ...options, fileName: file.name || "" });
  } catch {
    toast(L("Couldn't read that file — try a plain .txt or .md file.", "Impossible de lire ce fichier — essayez un simple fichier .txt ou .md."));
  }
}

function showSetupPasteFallback() {
  const box = $("setupPasteInput");
  const note = $("setupPasteNote");
  if (box) { box.hidden = false; box.focus(); }
  if (note) note.hidden = false;
}

async function importFromClipboard() {
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    showSetupPasteFallback();
    toast(L("Clipboard reading isn't available here — paste into the box below instead.", "La lecture du presse-papiers n’est pas disponible ici — collez plutôt dans la zone ci-dessous."));
    return;
  }
  try {
    const text = await navigator.clipboard.readText();
    if (!text || !text.trim()) {
      toast(L("Your clipboard is empty — copy some text first, then try again.", "Votre presse-papiers est vide — copiez d’abord un texte, puis réessayez."));
      return;
    }
    applyImportedText(text, { setup: true, fileName: "__clipboard__" });
  } catch {
    showSetupPasteFallback();
    toast(L("Clipboard access was blocked — paste into the box below instead.", "L’accès au presse-papiers a été bloqué — collez plutôt dans la zone ci-dessous."));
  }
}

function applyImportedText(text, options = {}) {
  const s0 = session();
  if (options.setup) {
    if (s0 && s0.phase === "fighting") {
      toast(L("Finish or abandon this fight first — importing would change the text for this attempt.", "Terminez ou abandonnez ce combat d’abord — importer changerait le texte de cette tentative."));
      return;
    }
    editor.value = text;
    state.text = text;
    lastEditorValue = text;
    setupImportName = options.fileName || "";
    if (selectedTrack === "typing") renderMonsterDetail();
    if (setupImportName === "__clipboard__") {
      const pasteBox = $("setupPasteInput");
      if (pasteBox) { pasteBox.value = ""; pasteBox.hidden = true; }
      const pasteNote = $("setupPasteNote");
      if (pasteNote) pasteNote.hidden = true;
    }
    syncSetupImportPanel();
    saveNow();
    toast(selectedTrack === "typing"
      ? L("Text imported. Pick a WPM goal, then Fight! — you'll type it exactly, paste disabled.", "Texte importé. Choisissez un objectif en WPM, puis Combattre ! — vous le taperez exactement, collage désactivé.")
      : L("Draft imported. Pick a goal, then Fight! — it becomes the original to rework.", "Brouillon importé. Choisissez un objectif, puis Combattre ! — il devient l’original à retravailler."));
    return;
  }
  if (s0 && s0.mode === "type" && s0.phase === "fighting") {
    toast(L("Finish or abandon this fight first \u2014 importing would change the text to type.", "Terminez ou abandonnez ce combat d’abord — importer changerait le texte à taper."));
    return;
  }
  editor.value = text;
  state.text = text;
  const s = session();
  if (s) {
    if (s.mode === "edit") {
      s.baseline = text;
      s.progress = 0;
      toast(L("Imported as the original text. Now rework it — changes will glow below.", "Importé comme texte original. Retravaillez-le maintenant — les changements brilleront ci-dessous."));
    } else {
      s.baselineCount = baselineCountFor(text, s.mode);
      s.syllableOverrides = {};
      toast(L("Text imported. Your fight continues from here.", "Texte importé. Votre combat continue d’ici."));
    }
    if (s.phase === "won" || s.phase === "lost") {
      // Importing to start over on the same monster: fresh attempt.
      if (s.mode === "edit") { s.phase = "fighting"; s.heroHp = 100; s.progress = 0; }
    }
  } else {
    toast(L("Text imported into your page.", "Texte importé dans votre page."));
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

  $("goalInput").addEventListener("input", () => {
    goalDirty = true;
    if (heroMode(heroById(selectedHeroId)) === "type") renderMonsterDetail();
  });
  $("fightForm").addEventListener("submit", (e) => { e.preventDefault(); startFight(); });

  $("setupDownload").addEventListener("click", downloadText);
  $("copyEmailBtn").addEventListener("click", copyContactEmail);
  editor.addEventListener("scroll", syncTypeBackdropScroll);
  $("setupImportBtn").addEventListener("click", () => $("setupImportInput").click());
  $("setupImportInput").addEventListener("change", (e) => {
    importTextFile(e.target.files && e.target.files[0], { setup: true });
    e.target.value = "";
  });
  $("setupClipboardBtn").addEventListener("click", importFromClipboard);
  $("setupPasteInput").addEventListener("input", () => {
    const text = $("setupPasteInput").value;
    if (text.trim()) applyImportedText(text, { setup: true, fileName: "__clipboard__" });
  });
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
      toast(L("Text copied to clipboard.", "Texte copié dans le presse-papiers."));
    } catch {
      editor.select();
      document.execCommand("copy");
      toast(L("Text copied to clipboard.", "Texte copié dans le presse-papiers."));
    }
  });

  $("resetSaveBtn").addEventListener("click", () => {
    if (window.confirm(L("Erase ALL Fighter's Block progress (EXP, wins, settings and your saved text)? This cannot be undone.", "Effacer TOUTE la progression Fighter's Block (EXP, victoires, paramètres et texte enregistré) ? Cette action est irréversible."))) {
      wiped = true;
      clearTimeout(saveTimer);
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
  applyLang();
  $("langToggle").addEventListener("click", () => setLang(isFr() ? "en" : "fr"));

  if (!storageAvailable()) {
    toast(L("Local storage looks unavailable — please keep a backup of your writing as you go.", "Le stockage local semble indisponible — gardez une copie de vos écrits au fur et à mesure."), 6000);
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
