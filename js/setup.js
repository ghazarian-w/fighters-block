import { ATTACK_OPTIONS, FONT_OPTIONS, GOAL_HINTS, HEROES, HERO_GRID, MONSTER_EDIT_INTERVAL_MULT, MONSTER_GRID, SIZE_OPTIONS, SPEED_OPTIONS, THEMES, THEME_ORDER, TRACKS, TRAITS, heroById, heroMode, heroUnlockTotal, monsterById } from "./data.js";
import { $, editor } from "./dom.js";
import { autoPause, hideCriticBubble, scheduleTick, session, syncEditorInputAttrs, typeDamageScaleFor, typePerHitDamage, typingGoalForDisplay } from "./fight.js";
import { L, behaviorNote, descOf, isFr, nameOf, trackLabel } from "./i18n.js";
import { saveSoon } from "./persistence.js";
import { expOf, goalHintKeyForHero, heroTraitActive, heroUnlocked, levelOf, monsterUnlocked, sessionTrait, totalLevelOf } from "./progression.js";
import { S, state } from "./state.js";
import { countWords, escapeHtml, expForLevel } from "./text.js";

/**
 * setup.js — setup screen rendering, settings application/controls,
 * player drawer and view switching back to setup.
 */
export function resolvedThemeId() {
  const s = state.settings;
  if (THEMES[s.theme]) return s.theme; // explicit choice wins
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "6" : "1";
}

export function themeOptions() {
  return THEME_ORDER.map((v) => ({ value: v, label: THEMES[v].label, labelFr: THEMES[v].labelFr }));
}

export function applySettings() {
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

export function fillSelect(id, options) {
  const el = $(id);
  el.innerHTML = options.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(isFr() && o.labelFr ? o.labelFr : o.label)}</option>`).join("");
}

export function initSettingsControls() {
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

export function unlockProgressText(hero) {
  if (!hero) return "";
  const need = heroUnlockTotal(hero);
  if (!need) return "";
  const label = trackLabel(hero.track);
  return L(
`Locked: reach total ${label} level ${need} \u2014 level up any ${label} hero to raise the total.`,
`Verrouillé : atteignez le niveau total ${label} de ${need} — montez le niveau d'un héros ${label} pour augmenter le total.`);
}

export function renderHeroGrid() {
  const grid = $("heroGrid");
  const slots = HERO_GRID[S.selectedTrack];
  grid.innerHTML = "";
  for (const hero of slots) {
    const unlocked = heroUnlocked(hero);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot" + (unlocked ? "" : " locked");
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(S.selectedHeroSlot === hero && unlocked));
    const need = heroUnlockTotal(hero);
    btn.setAttribute("aria-label", unlocked ? hero.name
      : (hero.locked ? `? (${L("locked", "verrouillé")})` : (L(
`Locked hero \u2014 unlocks at total ${trackLabel(hero.track)} level ${need}`,
`Héros verrouillé — se déverrouille au niveau total ${trackLabel(hero.track)} de ${need}`))));
    const img = document.createElement("img");
    img.src = unlocked ? hero.preview : "img/preview/0.png"; // obscured until unlocked
    img.alt = "";
    img.className = "pixelated";
    if (unlocked && hero.filter) img.style.filter = hero.filter;
    btn.appendChild(img);
    if (!unlocked && !hero.locked && need) {
      const badge = document.createElement("span");
      badge.className = "unlock-badge";
      badge.textContent = `${L("Lv", "Niv.")} ${need}`;
      btn.appendChild(badge);
    }
    btn.addEventListener("click", () => {
      S.selectedHeroSlot = hero;
      S.selectedHeroId = hero.id;
      renderHeroGrid();
      renderHeroDetail();
      renderMonsterDetail();
      syncFightBtn();
      if (unlocked) syncGoalHint();
    });
    grid.appendChild(btn);
  }
}

export function renderHeroDetail() {
  const hero = (S.selectedHeroSlot && HERO_GRID[S.selectedTrack].includes(S.selectedHeroSlot))
    ? S.selectedHeroSlot
    : (HERO_GRID[S.selectedTrack].find((h) => h.id === S.selectedHeroId) || HERO_GRID[S.selectedTrack][0]);
  const box = $("heroDetail");
  if (!hero) { box.innerHTML = ""; return; }
  if (hero.locked) {
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(descOf(hero))}</p>`;
    return;
  }
  if (!heroUnlocked(hero)) {
    const need = heroUnlockTotal(hero);
    const label = trackLabel(hero.track);
    box.innerHTML = L(
`<h3>Locked hero</h3>
    <div class="meta">Unlocks at total ${escapeHtml(label)} level ${need}</div>
    <p class="unlock-progress">${escapeHtml(unlockProgressText(hero))}</p>
    <p>Every level gained by any ${escapeHtml(label)} hero raises your ${escapeHtml(label)} total \u2014 spread the love, or pour it all into one favourite. Both work.</p>`,
`<h3>Héros verrouillé</h3>
    <div class="meta">Se déverrouille au niveau total ${escapeHtml(label)} de ${need}</div>
    <p class="unlock-progress">${escapeHtml(unlockProgressText(hero))}</p>
    <p>Chaque niveau gagné par un héros ${escapeHtml(label)} augmente votre total ${escapeHtml(label)} — répartissez l'amour, ou concentrez-le sur un favori. Les deux fonctionnent.</p>`);
    return;
  }
  const lvl = levelOf(hero.id);
  const exp = expOf(hero.id);
  const nextNeed = expForLevel(lvl + 1);
  const traitMeta = hero.trait ? TRAITS[hero.trait] : null;
  const traitNeed = hero.traitLevel || 1;
  const traitLine = traitMeta
    ? `<p class="unlock-progress">${L("Trait", "Trait")} \u2014 <strong>${escapeHtml(isFr() ? traitMeta.nameFr : traitMeta.name)}</strong>: ${escapeHtml(isFr() ? traitMeta.descFr : traitMeta.desc)}${lvl >= traitNeed ? "" : ` (${L(`unlocks at hero level ${traitNeed}`, `se d\u00e9bloque au niveau de h\u00e9ros ${traitNeed}`)})`}</p>`
    : "";
  box.innerHTML = L(
`
    <h3>${escapeHtml(hero.name)} (Level ${lvl})</h3>
    <div class="meta">${exp} EXP \u00b7 next level at ${nextNeed} EXP</div>
    <p>${escapeHtml(descOf(hero))}</p>${traitLine}`,
`
    <h3>${escapeHtml(hero.name)} (Niveau ${lvl})</h3>
    <div class="meta">${exp} EXP \u00b7 prochain niveau à ${nextNeed} EXP</div>
    <p>${escapeHtml(descOf(hero))}</p>${traitLine}`);
}

export function effectiveMonsterStats(monster, mode) {
  const m = mode || session()?.mode || "words";
  if (m === "type") {
    // Typing deliberately ignores the monster speed/attack settings: the goal
    // pace itself is the difficulty dial there (see typeDamageScaleFor).
    // Callers displaying Typing damage use typePerHitDamage, not this raw value.
    return { interval: monster.interval || 1000, damage: monster.damage || 1 };
  }
  const slow = (m === "edit" || m === "censor") ? MONSTER_EDIT_INTERVAL_MULT : 1; // cold text: monsters crawl in Editing
  const interval = Math.round((monster.interval || 1000) * parseFloat(state.settings.speedMul || "1") * slow);
  const damage = Math.max(1, Math.round((monster.damage || 1) * parseFloat(state.settings.attackMul || "1")));
  return { interval, damage };
}

export function renderMonsterGrid() {
  const grid = $("monsterGrid");
  grid.innerHTML = "";
  for (const monster of MONSTER_GRID) {
    const unlocked = monsterUnlocked(monster);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot" + (unlocked ? "" : " locked");
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(S.selectedMonsterSlot === monster && unlocked));
    btn.setAttribute("aria-label", unlocked ? nameOf(monster) : `${nameOf(monster)} (${L("locked", "verrouillé")})`);
    const img = document.createElement("img");
    img.src = monster.preview;
    img.alt = "";
    img.className = "pixelated";
    if (monster.filter) img.style.filter = monster.filter;
    btn.appendChild(img);
    btn.addEventListener("click", () => {
      S.selectedMonsterSlot = monster;
      S.selectedMonsterId = monster.id;
      renderMonsterGrid();
      renderMonsterDetail();
      syncFightBtn();
    });
    grid.appendChild(btn);
  }
}

export function renderMonsterDetail() {
  const monster = S.selectedMonsterSlot || MONSTER_GRID[0];
  const box = $("monsterDetail");
  if (!monster) { box.innerHTML = ""; return; }
  if (monster.locked) {
    box.innerHTML = `<h3>?</h3><p>${escapeHtml(descOf(monster))}</p>`;
    return;
  }
  const heroModeNow = heroMode(heroById(S.selectedHeroId));
  const heroNow = heroById(S.selectedHeroId);
  let { interval, damage } = effectiveMonsterStats(monster, heroModeNow);
  if (heroTraitActive(heroNow) === "interval133") interval = Math.round(interval * 1.33);
  const displayDamage = heroModeNow === "type"
    ? typePerHitDamage(monster, typingGoalForDisplay(heroNow && heroNow.trait === "cpmMode"), editor.value || state.text || "", heroNow && heroNow.trait === "cpmMode" ? "cpm" : "wpm").toFixed(1)
    : damage;
  let lockNote = "";
  if (heroModeNow === "edit" || heroModeNow === "censor") {
    lockNote += `<p class="unlock-progress">${L("Cold text: in this Editing fight the monster attacks half as often.", "Texte froid : dans ce combat d'édition, le monstre attaque deux fois moins souvent.")}</p>`;
  }
  if (!monsterUnlocked(monster)) {
    lockNote = L(
`<p class="unlock-progress">Win ${monster.winsToUnlock} fight${monster.winsToUnlock === 1 ? "" : "s"} to face this monster (${state.wins} won so far).</p>`,
`<p class="unlock-progress">Gagnez ${monster.winsToUnlock} combat${monster.winsToUnlock === 1 ? "" : "s"} pour affronter ce monstre (${state.wins} gagné${state.wins === 1 ? "" : "s"} pour l'instant).</p>`);
  }
  if (heroModeNow === "type") {
    lockNote += `<p class="unlock-progress">${L("Typing fights scale monster damage to your goal pace: at goal pace, your word heals roughly cancel its damage. Monster speed/attack settings don't apply here — the goal sets the difficulty.", "En dactylographie, les dégâts du monstre s’ajustent à votre allure cible : à cette allure, vos soins par mot compensent environ ses dégâts. Les réglages de vitesse/attaque du monstre ne s’appliquent pas ici : c’est l’objectif qui fixe la difficulté.")}</p>`;
  }
  box.innerHTML = L(
`
    <h3>${escapeHtml(nameOf(monster))}</h3>
    <div class="meta">Attacks every ${(interval / 1000).toFixed(1)}s · ${displayDamage} damage · ${escapeHtml(behaviorNote(monster.behavior, heroModeNow))}</div>
    <p>${escapeHtml(descOf(monster))}</p>${lockNote}`,
`
    <h3>${escapeHtml(nameOf(monster))}</h3>
    <div class="meta">Attaque toutes les ${(interval / 1000).toFixed(1)}s · ${displayDamage} dégâts · ${escapeHtml(behaviorNote(monster.behavior, heroModeNow))}</div>
    <p>${escapeHtml(descOf(monster))}</p>${lockNote}`);
}

export function syncGoalHint() {
  const hero = heroById(S.selectedHeroId);
  const mode = heroMode(hero);
  const hintKey = goalHintKeyForHero(hero);
  const hint = GOAL_HINTS[hintKey] || GOAL_HINTS[mode];
  $("goalUnit").textContent = isFr() ? (hint.labelFr || hint.label) : hint.label;
  $("goalVerb").textContent = mode === "type"
    ? L("Maintain", "Maintenez")
    : L("Reach", "Atteignez");
  $("goalSuffix").textContent = mode === "type"
    ? "."
    : L("before the monster knocks you out.", "avant que le monstre ne vous mette K.O.");
  $("goalHint").textContent =
    hintKey === "typecpm" ? L("Tip: this fight counts characters per minute, not WPM. Import the text first, then Fight!\u2014 curly punctuation variants count as straight.", "Astuce : ce combat compte les caract\u00e8res par minute, pas les mots. Importez le texte d'abord, puis Combattre ! \u2014 les variantes courbes de ponctuation comptent comme droites.")
    : mode === "sentences" ? L("Tip: only finished sentences count \u2014 end them with . ! or ?", "Astuce : seules les phrases termin\u00e9es comptent \u2014 terminez-les par . ! ou ?")
    : mode === "fragments" ? L("Tip: only short lines (5 words or fewer) count. Broken pieces, beautifully.", "Astuce : seules les lignes courtes (5 mots ou moins) comptent. Des fragments, en beaut\u00e9.")
    : (mode === "edit" || mode === "censor") ? L("Tip: paste or import the draft you want to rework first — Fight! takes it as the original.", "Astuce : collez ou importez le brouillon à retravailler d'abord — Fight ! le prend comme original.")
    : mode === "haiku" ? L("Tip: only lines that make a true 5-7-5 haiku count. Correct syllables by hand in the counter.", "Astuce : seuls les vers qui forment un vrai haïku 5-7-5 comptent. Corrigez les syllabes à la main dans le compteur.")
    : mode === "type" ? L("Tip: import or paste the text to type first, then Fight! Maintain your WPM average at the goal \u2014 curly punctuation variants count as straight.", "Astuce : importez ou collez d\u2019abord le texte \u00e0 taper, puis Combattre ! Maintenez votre moyenne en WPM \u00e0 l\u2019objectif \u2014 les variantes courbes de ponctuation comptent comme droites.")
    : "";
  const input = $("goalInput");
  if (!S.goalDirty) input.value = hint.suggested;
  input.max = hintKey === "typecpm" ? 2000 : mode === "lines" ? 10000 : mode === "haiku" ? 1000 : mode === "type" ? 250 : 100000;
}

export function syncSetupImportPanel() {
  const panel = $("setupImportPanel");
  if (!panel) return;
  const show = S.selectedTrack === "typing" || S.selectedTrack === "editing";
  panel.hidden = !show;
  if (!show) return;
  const isType = S.selectedTrack === "typing";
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
  const name = S.setupImportName === "__clipboard__"
    ? L(" from clipboard", " depuis le presse-papiers")
    : S.setupImportName ? ` “${S.setupImportName}”` : "";
  status.textContent = L(
`${isType ? "Text ready" : "Draft ready"}${name}: ${countWords(text)} ${countWords(text) === 1 ? "word" : "words"}, ${text.length} ${text.length === 1 ? "character" : "characters"}. ${isType ? "Fight! will ask you to type it exactly." : "Fight! will take it as the original to rework."}`,
`${isType ? "Texte prêt" : "Brouillon prêt"}${name} : ${countWords(text)} ${countWords(text) === 1 ? "mot" : "mots"}, ${text.length} caractère${text.length === 1 ? "" : "s"}. ${isType ? "Combattre ! vous demandera de le taper exactement." : "Combattre ! le prendra comme original à retravailler."}`);
}

export function syncFightBtn() {
  const heroReady = heroUnlocked(heroById(S.selectedHeroId));
  const monsterReady = monsterUnlocked(monsterById(S.selectedMonsterId));
  $("fightBtn").disabled = !(heroReady && monsterReady);
}

export function renderSetup() {
  const track = TRACKS.find((t) => t.id === S.selectedTrack);
  document.querySelectorAll(".track-tab").forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.track === S.selectedTrack));
  });
  $("trackBlurb").textContent = track
    ? L(`${track.blurb}\nTotal ${track.label} level: ${totalLevelOf(track.id)}.`,
      `${track.blurbFr || track.blurb}\nNiveau total ${trackLabel(track.id)} : ${totalLevelOf(track.id)}.`)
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

export function showSetup() {
  hideCriticBubble();
  editor.style.opacity = "1";
  document.body.classList.remove("type-mode");
  syncEditorInputAttrs(false);
  $("setupView").hidden = false;
  $("fightView").hidden = true;
  document.body.classList.remove("fighting");
  document.body.classList.remove("focus");
  clearTimeout(S.tickTimer);
  renderSetup();
}

export function closeDrawers() {
  document.querySelectorAll(".drawer").forEach((d) => {
    d.classList.remove("open");
    d.setAttribute("aria-hidden", "true");
  });
}

export function toggleDrawer(id) {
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

export function renderPlayerDrawer() {
  const s = session();
  const hero = s ? heroById(s.heroId) : heroById(S.selectedHeroId);
  const monster = s ? monsterById(s.monsterId) : monsterById(S.selectedMonsterId);
  let html = "";
  if (hero && !hero.locked) {
    const lvl = levelOf(hero.id);
    const exp = expOf(hero.id);
    html += L(
`<p><strong>${escapeHtml(hero.name)}</strong> — Level ${lvl}<br>${exp} EXP (next level at ${expForLevel(lvl + 1)} EXP)</p>`,
`<p><strong>${escapeHtml(hero.name)}</strong> — Niveau ${lvl}<br>${exp} EXP (prochain niveau à ${expForLevel(lvl + 1)} EXP)</p>`);
    for (const t of TRACKS) {
      const total = totalLevelOf(t.id);
      const tLabel = trackLabel(t.id);
      const next = HEROES.filter((h) => h.track === t.id && !heroUnlocked(h))
        .sort((a, b) => heroUnlockTotal(a) - heroUnlockTotal(b))[0];
      html += next
        ? L(`<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 next hero unlocks at total level ${heroUnlockTotal(next)} (${Math.max(0, heroUnlockTotal(next) - total)} to go). Keep levelling any ${escapeHtml(t.label)} heroes.</p>`,
          `<p><strong>total ${escapeHtml(tLabel)} : ${total}</strong> — le prochain héros se déverrouille au niveau total ${heroUnlockTotal(next)} (encore ${Math.max(0, heroUnlockTotal(next) - total)}). Continuez à monter le niveau de vos héros ${escapeHtml(tLabel)}.</p>`)
        : L(`<p><strong>${escapeHtml(t.label)} total: ${total}</strong> \u2014 every ${escapeHtml(t.label)} hero is awake and ready. \u2713</p>`,
          `<p><strong>total ${escapeHtml(tLabel)} : ${total}</strong> — tous les héros ${escapeHtml(tLabel)} sont éveillés et prêts. \u2713</p>`);
    }
  }
  html += L(`<p>Fights won: <strong>${state.wins}</strong>`, `<p>Combats gagnés : <strong>${state.wins}</strong>`);
  if (monster && !monster.locked) {
    const modeNow = s ? s.mode : heroMode(hero);
    let { interval, damage } = effectiveMonsterStats(monster, modeNow);
    const drawerTrait = s ? sessionTrait(s) : heroTraitActive(hero);
    if (drawerTrait === "interval133") interval = Math.round(interval * 1.33);
    const shownDamage = modeNow === "type"
      ? typePerHitDamage(monster, s ? s.goal : typingGoalForDisplay(hero && hero.trait === "cpmMode"), s ? (s.baseline || "") : (editor.value || state.text || ""), s ? (s.typeKind || "wpm") : (hero && hero.trait === "cpmMode" ? "cpm" : "wpm")).toFixed(1)
      : damage;
    html += L(
`<br>Facing: <strong>${escapeHtml(nameOf(monster))}</strong> — every ${(interval / 1000).toFixed(1)}s, ${shownDamage} damage`,
`<br>Face à : <strong>${escapeHtml(nameOf(monster))}</strong> — toutes les ${(interval / 1000).toFixed(1)}s, ${shownDamage} dégâts`);
  }
  html += `</p>`;
  $("playerStats").innerHTML = html;
}

/* ------------------------------- download / import / copy ------------------------------- */

