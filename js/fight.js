import { criticPick } from "./critic.js";
import { GOAL_HINTS, HEROES, MONSTER_EDIT_INTERVAL_MULT, heroById, heroMode, monsterById } from "./data.js";
import { $, clamp, editor, reducedMotion } from "./dom.js";
import { L, isFr, nameOf, trackLabel } from "./i18n.js";
import { saveNow, saveSoon } from "./persistence.js";
import { goalHintKeyForHero, heroTraitActive, heroUnlocked, hpCapForTrait, levelOf, monsterUnlocked, sessionHpCap, sessionTrait, typePaceRounded } from "./progression.js";
import { applySettings, closeDrawers, showSetup } from "./setup.js";
import { S, state } from "./state.js";
import { save } from "./store.js";
import { HAIKU_PATTERN, binaryEncode, countFragmentLines, countLines, countSentences, countWords, diffWords, escapeHtml, haikuProgress, lineSyllables, morseEncode } from "./text.js";
import { toast } from "./toast.js";

/**
 * fight.js — the fight engine: progress/typing math, monster ticks,
 * HUD, critic bubble, win/lose, mode panels and fight start/end.
 */
export function updatePauseBtn() {
  $("pauseBtn").innerHTML = `${S.paused ? L("Resume", "Reprendre") : L("Pause", "Pause")} <span class="kbd">Ctrl+Alt+P</span>`;
  $("pauseBtn").setAttribute("aria-pressed", String(S.paused));
}

export function setPaused(v, announce = true) {
  S.paused = v;
  const s = session();
  if (s) { s.paused = v; saveSoon(); }
  updatePauseBtn();
  updateHud();
  if (announce && !document.hidden) toast(v ? L("Paused. The monster waits (uncharacteristically patient).", "Pause. Le monstre attend (incroyablement patient pour une fois).") : L("Fight on!", "Continuez le combat !"));
}

export function togglePause() {
  if (!session() || $("fightView").hidden) return;
  setPaused(!S.paused);
}

/** Pause automatically when a menu / file dialog opens mid-fight. Returns true if it S.paused. */
export function autoPause(reason) {
  const s = session();
  if (!s || s.phase !== "fighting" || S.paused) return false;
  setPaused(true, false);
  const frReason = { "while the menu is open": "pendant que le menu est ouvert", "to save your text": "pour enregistrer votre texte" }[reason] || reason;
  toast(L(`Paused ${reason} — press Resume (Ctrl+Alt+P) when you're back.`, `Pause ${frReason} — appuyez sur Reprendre (Ctrl+Alt+P) pour revenir.`), 4200);
  return true;
}

export function toggleFocusMode() {
  if ($("fightView").hidden) return;
  const on = document.body.classList.toggle("focus");
  $("focusBtn").setAttribute("aria-pressed", String(on));
  if (on) editor.focus();
  toast(on ? L("Focus mode: just the bars and numbers. Ctrl+Alt+F to restore the stage.", "Mode concentration : les barres et les chiffres seulement. Ctrl+Alt+F pour restaurer la scène.") : L("Focus mode off.", "Mode concentration désactivé."), 2200);
}

/* ------------------------------- settings ------------------------------- */

export function setFavicon(hpFrac) {
  const n = hpFrac > 0.8 ? 5 : hpFrac > 0.6 ? 4 : hpFrac > 0.4 ? 3 : hpFrac > 0.2 ? 2 : 1;
  $("favicon").href = `img/favicon${n}.png`;
}

/* ------------------------------- setup screen ------------------------------- */

export function session() { return state.session; }

export function baselineCountFor(text, mode) {
  if (mode === "words" || mode === "edit" || mode === "type") return countWords(text);
  if (mode === "lines") return countLines(text);
  if (mode === "haiku") return haikuProgress(text, {}).verses;
  if (mode === "sentences") return countSentences(text);
  if (mode === "fragments") return countFragmentLines(text);
  return 0; // censor counts deletions directly, no baseline offset
}
export function lineDivergence(baseline, text) {
  const a = (baseline || "").split("\n");
  const b = (text || "").split("\n");
  let diff = Math.abs(a.length - b.length);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) diff++;
  return diff;
}
export function diffTokenCounts(ops) {
  let add = 0, del = 0;
  for (const op of ops || []) {
    if (op.type === "add") add += countWords(op.text);
    else if (op.type === "del") del += countWords(op.text);
  }
  return { add, del };
}

/** Raw (non-monotonic) progress of `text` under the active session. */
export function rawProgress(text, s) {
  switch (s.mode) {
    case "words": return countWords(text) - s.baselineCount;
    case "lines": return countLines(text) - s.baselineCount;
    case "haiku": return haikuProgress(text, s.syllableOverrides || {}).verses - (s.baselineCount || 0);
    case "sentences": return countSentences(text) - s.baselineCount;
    case "fragments": return countFragmentLines(text) - (s.baselineCount || 0);
    case "censor": return diffTokenCounts(diffWords(s.baseline || "", text).ops).del;
    case "edit": {
      const d = diffWords(s.baseline || "", text);
      if (d.tooLarge) return sessionTrait(s) === "binaryTransform" ? lineDivergence(s.baseline || "", text) : 0;
      const counts = diffTokenCounts(d.ops);
      // Strunk: deletions count double. Otherwise the historical churn metric
      // (added/removed segments) is preserved for everyone else.
      return sessionTrait(s) === "deletionsDouble" ? counts.add + counts.del * 2 : d.churn;
    }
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
export function typeCharKey(ch) {
  if (!ch) return "";
  if (TYPE_APOSTROPHES.includes(ch)) return "'";
  if (TYPE_DOUBLE_QUOTES.includes(ch)) return "\"";
  if (TYPE_DASHES.includes(ch)) return "-";
  if (TYPE_SPACES.includes(ch)) return " ";
  return ch;
}
export function typeCharsMatch(a, b) {
  return a === b || typeCharKey(a) === typeCharKey(b);
}
export function typeEllipsisLenAt(str, i) {
  if (str.startsWith("...", i)) return 3;
  if (str[i] === "\u2026") return 1;
  return 0;
}
export function typeAlignPrefix(val, target) {
  let ti = 0, tj = 0;
  while (ti < val.length && tj < target.length) {
    const tEll = typeEllipsisLenAt(target, tj), vEll = typeEllipsisLenAt(val, ti);
    if (tEll && vEll && tEll !== vEll) { tj += tEll; ti += vEll; continue; }
    if (!typeCharsMatch(val[ti], target[tj])) break;
    ti++; tj++;
  }
  return { typed: ti, target: tj };
}
export function typeTypedToTargetPos(val, target, typedPos) {
  let ti = 0, tj = 0;
  const limit = Math.min(typedPos, val.length);
  while (ti < limit && tj < target.length) {
    const tEll = typeEllipsisLenAt(target, tj), vEll = typeEllipsisLenAt(val, ti);
    if (tEll && vEll && tEll !== vEll && ti + vEll <= limit) { tj += tEll; ti += vEll; continue; }
    ti++; tj++;
  }
  return tj;
}

export function updateProgressFromText() {
  const s = session();
  if (!s) return;
  if (s.mode === "type") {
    pumpClock(Date.now());
    const target = s.baseline || "";
    const val = editor.value;
    const c = typeAlignPrefix(val, target).target;
    const prevNow = s.correctNow || 0;
    s.correctNow = c;
    if (c > prevNow && !s.clockStarted) { s.clockStarted = true; S.lastClockAt = Date.now(); }
    const prevProgress = s.progress || 0;
    const nextProgress = Math.max(prevProgress, c); // monster HP never goes back up
    let completedWords = 0;
    for (let p = prevProgress + 1; p <= nextProgress; p++) {
      if (!/\s/.test(target[p - 1]) && (p === target.length || /\s/.test(target[p]))) completedWords++;
    }
    s.progress = nextProgress;
    const wordHeal = sessionTrait(s) === "healWord1" ? 1 : sessionTrait(s) === "healWord4" ? 4 : 2;
    if (completedWords > 0) heal(completedWords * wordHeal); // Typing heals only on finished words
    if (s.phase === "fighting" && target.length > 0 && c >= target.length) {
      winFight(); // finishing always wins; EXP scales to your actual average WPM
    }
    updateHud();
    renderTypePanel();
    renderTypeTarget();
    return;
  }
  const prevProgress = s.progress || 0;
  const raw = rawProgress(editor.value, s);
  if (sessionTrait(s) === "actPayoff" && raw > (s.payoffMark || 0)) {
    const crossed = Math.floor(raw / 10) - Math.floor((s.payoffMark || 0) / 10);
    s.payoffMark = raw;
    if (crossed > 0) { s.bonusProgress = (s.bonusProgress || 0) + crossed; heal(5 * crossed); }
  }
  // Deleting text never heals the monster: progress only moves forward.
  // Trait bonuses live in bonusProgress so raw catch-up cannot absorb them.
  s.progress = Math.max(prevProgress, raw + (s.bonusProgress || 0), 0);
  if (s.phase === "fighting" && s.progress >= s.goal) winFight();
  updateHud();
}

export function barColor(frac) {
  return frac > 0.8 ? "#78ae8c" : frac > 0.6 ? "#c1d193" : frac > 0.4 ? "#ffe5a3" : frac > 0.2 ? "#f6ba9e" : "#e5959e";
}

export function updateHud() {
  const s = session();
  if (!s) return;
  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  const monsterTotal = s.mode === "type" ? (s.textLength || 1) : s.goal;
  const monsterHp = Math.max(0, monsterTotal - (s.progress || 0));
  const mFrac = monsterTotal > 0 ? monsterHp / monsterTotal : 0;
  const hpCap = sessionHpCap(s);
  const hFrac = clamp((s.heroHp || 0) / hpCap, 0, 1);
  $("hudMonsterName").textContent = monster ? nameOf(monster) : L("Monster", "Monstre");
  $("hudMonsterHp").textContent = monsterHp;
  $("hudMonsterTotal").textContent = monsterTotal;
  $("hudHeroName").textContent = hero ? hero.name : L("Fighter", "Combattant");
  $("hudHeroHp").textContent = `${Math.max(0, Math.round(s.heroHp || 0))}/${hpCap}`;
  $("pausedNote").hidden = !S.paused;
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

export function effectiveIntervalMs() {
  const s = session();
  if (!s) return 1000;
  const monster = monsterById(s.monsterId);
  if (!monster) return 1000;
  let ms = (monster.interval || 1000) * (s.mode === "type" ? 1 : parseFloat(state.settings.speedMul || "1")); // Typing ignores monster-speed setting
  if (sessionTrait(s) === "interval133") ms *= 1.33; // Rose sees the blows coming
  if (s.mode === "edit" || s.mode === "censor") ms *= MONSTER_EDIT_INTERVAL_MULT; // cold text slows the monster
  if (monster.behavior === "enrage") {
    const total = s.mode === "type" ? (s.textLength || 1) : s.goal;
    const frac = total > 0 ? Math.max(0, total - (s.progress || 0)) / total : 0;
    let ramp = s.mode === "type" ? 0.55 + 0.45 * frac : 0.25 + 0.75 * frac; // Typing: gentler ramp (max ~1.8x DPS)
    if (sessionTrait(s) === "enrageHalf") ramp = (1 + ramp) / 2;
    ms *= ramp;
  }
  return Math.max(60, ms);
}

export function scheduleTick() {
  clearTimeout(S.tickTimer);
  S.tickTimer = setTimeout(onMonsterTick, effectiveIntervalMs());
}

export function onMonsterTick() {
  const s = session();
  pumpClock(Date.now());
  if (!s || s.phase !== "fighting" || S.paused || document.hidden) {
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
  const idleMs = now - S.lastTypeAt;
  let dmg = monster.damage || 1;
  let strike = true;
  let pauseMul = 1;
  const traitNow = sessionTrait(s);

  if (s.mode === "type") {
    // Typing fights are about pace, not pauses: idle time is ignored.
    const belowPace = !s.clockStarted || typePaceRounded(s) < s.goal;
    switch (monster.behavior) {
      case "pauseWhileTyping":
        strike = belowPace; // only lands hits while your pace is under target
        if (traitNow === "pauseHalf") pauseMul = 0.5;
        break;
      case "idleStrikes":
        strike = true;
        if (belowPace && traitNow !== "idleNoDouble") dmg *= 2; // creeps in harder while you're under target pace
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
        if (traitNow === "pauseHalf") pauseMul = 0.5;
        break;
      case "idleStrikes":
        strike = idleMs >= 1200;
        if (idleMs >= 4000 && traitNow !== "idleNoDouble") dmg *= 2;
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
    dealDamage(amount * pauseMul, monster);
  }
  scheduleTick();
}

export function applyAlbusFade(s) {
  // Fully invisible from the 7th rewind on (1 - 7*0.15 < 0, clamped to 0).
  editor.style.opacity = String(Math.max(0, 1 - (s.revives || 0) * 0.15));
}
export function dealDamage(amount, monster) {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  const traitNow = sessionTrait(s);
  if (traitNow === "criticInvuln") return; // Lord Vlad does not do damage taken
  if (traitNow === "effortless") amount *= 0.5;
  else if (traitNow === "armor75") amount *= 0.75;
  s.heroHp = (s.heroHp || 0) - amount;
  if (s.heroHp <= 0) {
    if (traitNow === "restart100") {
      s.revives = (s.revives || 0) + 1;
      s.heroHp = sessionHpCap(s);
      applyAlbusFade(s);
      toast(L(`Revolve! (x${s.revives})`, `Révolution ! (×${s.revives})`));
    } else if (traitNow === "reboot25" && !s.rebootUsed) {
      s.rebootUsed = true;
      s.heroHp = 25;
      toast(L("Rebooted! Back at 25 HP.", "Redémarré ! De retour à 25 PV."));
    } else {
      s.heroHp = 0;
    }
  }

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
    clearTimeout(S.attackSwapTimer);
    S.attackSwapTimer = setTimeout(() => { el.src = monster.sprite; }, 300);
  }
  updateHud();
  saveSoon();
  if (s.heroHp <= 0) loseFight();
}

export function heal(amount = 1) {
  const s = session();
  if (!s || S.paused || s.phase !== "fighting") return;
  s.heroHp = clamp((s.heroHp || 0) + amount, 0, sessionHpCap(s));
  const hero = heroById(s.heroId);
  if (hero && hero.magicSet && !reducedMotion) {
    const magic = $("magicSprite");
    S.magicCounter += 1;
    magic.src = `img/set/${hero.magicSet}/${S.magicCounter % 10}.png`;
    magic.classList.add("show");
    clearTimeout(S.magicHideTimer);
    S.magicHideTimer = setTimeout(() => magic.classList.remove("show"), 160);
  }
}

/* ----- Lord Vlad, critic in the stands ----- */

let criticHideTimer = null;
export function hideCriticBubble() {
  const b = $("criticBubble");
  if (b) b.hidden = true;
}
export function showCriticBubble() {
  const s = session();
  if (!s || s.phase !== "fighting" || S.paused || document.hidden || $("fightView").hidden) { hideCriticBubble(); return; }
  if (sessionTrait(s) !== "criticInvuln") { hideCriticBubble(); return; }
  const b = $("criticBubble");
  if (!b) return;
  b.textContent = criticPick(s, editor.value);
  b.hidden = false;
  clearTimeout(criticHideTimer);
  criticHideTimer = setTimeout(hideCriticBubble, 5200);
}

/* ----- win / lose ----- */

export function newlyUnlockedHeroes(beforeIds) {
  return HEROES.filter((h) => !beforeIds.has(h.id) && heroUnlocked(h));
}

export function winFight() {
  const s = session();
  if (!s || s.phase !== "fighting") return;
  s.phase = "won";
  s.heroHp = clamp(s.heroHp || 0, 0, sessionHpCap(s));
  if (!state.fighters[s.heroId]) state.fighters[s.heroId] = { exp: 0 };
  const unlockedBefore = new Set(HEROES.filter((h) => heroUnlocked(h)).map((h) => h.id));
  const expPerUnit = GOAL_HINTS[s.mode]?.expPerUnit || 1;
  let expGain = s.mode === "type"
    ? (s.typeKind === "cpm"
      ? Math.max(1, Math.round(Math.min(s.goal, Math.round(typeCpm(s))) / 5))
      : Math.max(1, Math.min(s.goal, typeWpmRounded(s)))) * expPerUnit
    : s.goal * expPerUnit;
  const winTrait = sessionTrait(s);
  if (winTrait === "exp50") expGain = Math.round(expGain * 1.5);
  else if (winTrait === "effortless") expGain = Math.round(expGain * 2);
  state.fighters[s.heroId].exp += expGain;
  state.wins += 1;

  const hero = heroById(s.heroId);
  const monster = monsterById(s.monsterId);
  $("endTitle").textContent = L("Victory!", "Victoire !");
  const reviveNote = s.revives ? L(` (Revolves: ${s.revives}.)`, ` (Révolutions : ${s.revives}.)`) : "";
  $("endText").textContent = L(
`${hero ? hero.name : "Your hero"} defeated ${monster ? nameOf(monster) : "the monster"}! ` +
      `+${expGain} EXP (now Level ${levelOf(s.heroId)}).${reviveNote} The monster was never the real blocker, was it?`,
`${hero ? hero.name : "Votre héros"} a vaincu ${monster ? nameOf(monster) : "le monstre"} ! +${expGain} EXP (maintenant niveau ${levelOf(s.heroId)}).${reviveNote} Le monstre n'a jamais été le vrai blocage, si ?`);
  showEndOverlaySoon();
  const unlockMsgs = newlyUnlockedHeroes(unlockedBefore).map((h) => L(`${h.name} joined the fight! (${trackLabel(h.track)} total level reached.)`, `${h.name} a rejoint le combat ! (niveau total ${trackLabel(h.track)} atteint.)`));
  saveNow();
  updateHud();
  setTimeout(() => {
    toast(`${L("Victory!", "Victoire !")} +${expGain} EXP`);
    unlockMsgs.forEach((m, i) => setTimeout(() => toast(m, 4200), 1400 * (i + 1)));
  }, 350);
}

export function loseFight(reason = "hp") {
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
    $("endText").textContent = L(
"Your hero is down \u2014 and your writing is gone with it. Blank page, saved copy erased: you asked for stakes, and the stakes collected. Breathe. Then write it again, better.",
"Votre héros est à terre — et votre texte a disparu avec lui. Page blanche, copie sauvegardée effacée : vous avez demandé des enjeux, et les enjeux ont encaissé. Respirez. Puis réécrivez-le, en mieux.");
  } else {
    $("endText").textContent = L(
"Your hero is down \u2014 but your words are still on the page, and that's the part that counts. " +
        "Download your text, catch your breath, and pick a slower monster next time.",
"Votre héros est à terre — mais vos mots sont toujours sur la page, et c’est ça qui compte. Téléchargez votre texte, reprenez votre souffle, et choisissez un monstre plus lent la prochaine fois.");
  }
  saveNow();
  updateHud();
  showEndOverlaySoon();
}

export function showEndOverlaySoon() {
  const s = session();
  if (!s || s.acknowledged) return;
  setTimeout(() => {
    if (session() && !session().acknowledged) $("endOverlay").hidden = false;
  }, 450);
}

/* ------------------------------- side panels ------------------------------- */

let syllableTimer = null;
export function scheduleSyllableRender() {
  clearTimeout(syllableTimer);
  syllableTimer = setTimeout(renderSyllablePanel, 200);
}

export function renderSyllablePanel() {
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
export function scheduleDiffRender() {
  clearTimeout(diffTimer);
  diffTimer = setTimeout(renderDiff, 250);
}

export function renderDiff() {
  const s = session();
  const view = $("diffView");
  if (!s || (s.mode !== "edit" && s.mode !== "censor")) { view.hidden = true; return; }
  view.hidden = false;
  const diff = diffWords(s.baseline || "", editor.value);
  $("diffChurn").textContent = diff.tooLarge ? "" : L(`(${diff.churn} change${diff.churn === 1 ? "" : "s"})`, `(${diff.churn} changement${diff.churn === 1 ? "" : "s"})`);
  if (diff.tooLarge) {
    $("diffContent").innerHTML = `<em>${L("Diff preview S.paused for very large texts — keep writing, your changes still count.", "Aperçu des changements en pause pour très grands textes — continuez à écrire, vos changements comptent toujours.")}</em>`;
    return;
  }
  $("diffContent").innerHTML = diff.ops.map((op) => {
    const t = escapeHtml(op.text);
    return op.type === "add" ? `<ins>${t}</ins>` : op.type === "del" ? `<del>${t}</del>` : t;
  }).join("");
}

export function pumpClock(now) {
  if (S.lastClockAt == null) { S.lastClockAt = now; return; }
  const s = session();
  if (s && s.mode === "type" && s.phase === "fighting" && s.clockStarted && !S.paused && !document.hidden) {
    s.activeMs = (s.activeMs || 0) + (now - S.lastClockAt);
  }
  S.lastClockAt = now;
}

export function typeWpm(s) {
  const mins = (s.activeMs || 0) / 60000;
  return mins > 0 ? ((s.correctNow || 0) / 5) / mins : 0;
}
export function typeWpmRounded(s) {
  // The meter displays whole WPM, so goal checks use the same rounded value:
  // a displayed "20 WPM" against a 20 target must never read as "too slow".
  return Math.round(typeWpm(s));
}
export function typeHealPerSecondAtGoal(goal, targetText, kind = "wpm") {
  // Expected HP/second from word heals (+2 HP per finished word) if the player
  // types exactly at the goal WPM, given this text's average word length.
  const text = targetText || "";
  const words = Math.max(1, countWords(text));
  const avgCharsPerWord = text ? Math.max(1, text.length / words) : 6;
  const charsPerSecond = kind === "cpm" ? goal / 60 : goal * 5 / 60;
  const wordsPerSecond = charsPerSecond / avgCharsPerWord;
  return 2 * wordsPerSecond;
}
export function typeDamageScaleFor(monster, goal, targetText, kind = "wpm") {
  // Scales a monster's base DPS so that, at the goal pace, HP healed per second
  // roughly cancels damage taken (times the monster's toughness factor).
  // Text length then changes fight duration, not who wins: sustained pace does.
  // The monster speed/attack settings are deliberately NOT folded in: applying
  // them would move the break-even pace off the labelled goal (at Hulk x3 plus
  // Turret x4, "maintain 40 WPM" would secretly demand ~480 WPM), and cancelling
  // them out — the alternative — would leave two dead dials. In Typing the goal
  // itself is the difficulty dial, so it is the only one that counts.
  const baseDps = ((monster.damage || 1) / Math.max(0.001, (monster.interval || 1000) / 1000));
  return (typeHealPerSecondAtGoal(goal, targetText, kind) / Math.max(0.001, baseDps)) * (monster.typeScale || 1);
}
export function typingGoalForDisplay(cpm = false) {
  // The goal input can still hold another track's value while switching tracks;
  // fall back to the Typing suggestion outside the Typing range.
  const g = parseInt($("goalInput").value, 10);
  const max = cpm ? 2000 : 250;
  const fallback = cpm ? (GOAL_HINTS.typecpm.suggested || 250) : (GOAL_HINTS.type.suggested || 40);
  return Number.isFinite(g) && g >= 1 && g <= max ? g : fallback;
}
export function typeDamageScale(s, monster) {
  return typeDamageScaleFor(monster, s.goal, s.baseline || "", s.typeKind || "wpm");
}
export function typePerHitDamage(monster, goal, targetText, kind = "wpm") {
  return (monster.damage || 1) * typeDamageScaleFor(monster, goal, targetText, kind);
}
export function typeCpm(s) {
  const mins = (s.activeMs || 0) / 60000;
  return mins > 0 ? (s.correctNow || 0) / mins : 0;
}

export function renderTypePanel() {
  const s = session();
  if (!s || s.mode !== "type") return;
  pumpClock(Date.now());
  const wpm = typeWpm(s), cpm = typeCpm(s);
  const cpmKind = s.typeKind === "cpm";
  const totalKeys = (s.keyCorrect || 0) + (s.keyWrong || 0);
  const acc = totalKeys ? Math.round(100 * (s.keyCorrect || 0) / totalKeys) : 100;
  const secs = Math.floor((s.activeMs || 0) / 1000);
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, "0");
  const paceOk = cpmKind ? Math.round(cpm) >= s.goal : Math.round(wpm) >= s.goal;
  const paceClass = paceOk ? "pace-ok" : "pace-bad";
  $("typeStats").innerHTML = L(
`<p><strong>Target:</strong> ${s.goal} ${cpmKind ? "characters/min" : "wpm"}</p>
       <p class="type-wpm ${paceClass}">${cpmKind ? `${cpm.toFixed(0)} CPM` : `${Math.round(wpm)} WPM`} <span>(average)</span></p>
       ${cpmKind ? `<p>Words/min: ${Math.round(wpm)}</p>` : `<p>Characters/min: ${cpm.toFixed(0)}</p>`}
       <p>Accuracy: ${acc}%</p>
       <p>Errors: ${s.keyWrong || 0} \u00b7 Corrections: ${s.corrections || 0}</p>
       <p>Progress: ${s.correctNow || 0} / ${(s.baseline || "").length} chars</p>
       <p>Time: ${mm}:${ss}</p>`,
`<p><strong>Objectif :</strong> ${s.goal} ${cpmKind ? "caract\u00e8res/min" : "mots/min"}</p>
       <p class="type-wpm ${paceClass}">${cpmKind ? `${cpm.toFixed(0)} CPM` : `${Math.round(wpm)} WPM`} <span>(moyenne)</span></p>
       ${cpmKind ? `<p>Mots/min : ${Math.round(wpm)}</p>` : `<p>Caract\u00e8res/min : ${cpm.toFixed(0)}</p>`}
       <p>Pr\u00e9cision : ${acc} %</p>
       <p>Erreurs : ${s.keyWrong || 0} \u00b7 Corrections : ${s.corrections || 0}</p>
       <p>Progression : ${s.correctNow || 0} / ${(s.baseline || "").length} caract\u00e8res</p>
       <p>Temps : ${mm}:${ss}</p>`);
}

export function syncTypeBackdropScroll() {
  const backdrop = $("typeTarget");
  if (!backdrop) return;
  backdrop.scrollTop = editor.scrollTop;
  backdrop.scrollLeft = editor.scrollLeft;
}

export function renderTypeTarget() {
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

export function syncEditorInputAttrs(isTypeFight) {
  editor.spellcheck = !isTypeFight;
  // Mobile keyboards autocorrect/autocapitalize by default; in Typing mode a
  // silently rewritten character would desync the caret from the ghost text
  // (and whole-word replacements trip the multi-char paste guard).
  for (const attr of ["autocomplete", "autocorrect", "autocapitalize"]) {
    if (isTypeFight) editor.setAttribute(attr, "off");
    else editor.removeAttribute(attr);
  }
}

export function refreshModePanels() {
  const s = session();
  const isSyllable = !!s && (s.mode === "lines" || s.mode === "haiku");
  $("syllablePanel").hidden = !isSyllable;
  $("diffView").hidden = !(s && (s.mode === "edit" || s.mode === "censor"));
  const isType = !!s && s.mode === "type";
  document.body.classList.toggle("type-mode", isType);
  syncEditorInputAttrs(isType);
  $("typePanel").hidden = !isType;
  $("typeTarget").hidden = !isType;
  if (isSyllable) renderSyllablePanel();
  if (isType) { renderTypePanel(); renderTypeTarget(); }
}

/* ------------------------------- view switching ------------------------------- */

export function setEditorPlaceholder() {
  const s = session();
  if (!s) return;
  const placeholders = isFr() ? {
    words: "Bonjour, aventurier ! Continuez à écrire pour blesser le monstre — mettez la pause à tout moment depuis la barre d'outils ci-dessus.",
    lines: "Écrivez un vers, appuyez sur Entrée, écrivez-en un autre. Chaque vers frappe le monstre.",
    haiku: "Cinq syllabes, puis sept, puis cinq. Trois vers véritables = un coup. Le compteur de syllabes est sur le côté.",
    edit: "Retravaillez votre texte ici. Les ajouts brillent en vert et les suppressions en rouge dans la vue des changements ci-dessous.",
    censor: "Supprimez des mots\u202f: seules les suppressions comptent contre le monstre.",
    sentences: "\u00c9crivez des phrases termin\u00e9es (. ! ?) \u2014 chacune frappe le monstre.",
    fragments: "\u00c9crivez de courtes lignes (5 mots ou moins) \u2014 chaque fragment compte.",
    type: "Tapez le texte pâle exactement, aussi vite que possible. Terminer un mot soigne +2 PV ; une erreur fait disparaître la lettre jusqu’à la correction. Le collage est désactivé.",
  } : {
    words: "Hello, adventurer! Keep writing to hurt the monster — pause it any time from the toolbar above.",
    lines: "Write a line, press Enter, write another. Every line hits the monster.",
    haiku: "Five syllables, then seven, then five. Three true lines = one hit. The syllable counter is on the side.",
    edit: "Rework your text here. Additions glow green and deletions red in the changes view below.",
    censor: "Delete words: only deletions count against the monster.",
    sentences: "Write finished sentences (. ! ?) \u2014 each one hits the monster.",
    fragments: "Write short lines (5 words or fewer) \u2014 each fragment counts.",
    type: "Type the pale text exactly, as fast as you can. Finishing a word heals +2 HP; a mistake makes that letter vanish until you backspace. Paste is disabled.",
  };
  editor.placeholder = placeholders[s.mode] || placeholders.words;
}

export function showFight() {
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
  if (session()?.revives) applyAlbusFade(session()); else editor.style.opacity = "1";
  setEditorPlaceholder();
  S.lastEditorValue = editor.value;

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

  S.paused = !!s.paused;
  updatePauseBtn();

  applySettings();
  refreshModePanels();
  updateProgressFromText();
  updateHud();
  S.lastTypeAt = Date.now();
  scheduleTick();
  if (s.phase === "won" || s.phase === "lost") {
    $("endTitle").textContent = s.phase === "won" ? L("Victory!", "Victoire !") : L("Knocked out!", "K.O. !");
    $("endText").textContent = s.phase === "won"
      ? L("You already won this fight — your EXP is banked. Keep writing, download your text, or find a new monster.", "Vous avez déjà gagné ce combat — votre EXP est en banque. Continuez à écrire, téléchargez votre texte ou trouvez un nouveau monstre.")
      : L("This fight already ended with your hero knocked out. Your words are safe on the page.", "Ce combat s’est déjà terminé sur un K.O. Vos mots sont en sécurité sur la page.");
    if (!s.acknowledged) $("endOverlay").hidden = false;
  }
  editor.focus();
  if (sessionTrait(s) === "criticInvuln") setTimeout(showCriticBubble, 1200);
}

/* ------------------------------- starting / ending fights ------------------------------- */

export function startFight() {
  const hero = heroById(S.selectedHeroId);
  const monster = monsterById(S.selectedMonsterId);
  if (!hero || !heroUnlocked(hero)) { toast(L("That hero is still locked.", "Ce héros est encore verrouillé.")); return; }
  if (!monster || !monsterUnlocked(monster)) { toast(L("That monster is still locked.", "Ce monstre est encore verrouillé.")); return; }
  const mode = heroMode(hero);
  const hintKey = goalHintKeyForHero(hero);
  const hint = GOAL_HINTS[hintKey] || GOAL_HINTS[mode];
  const goal = parseInt($("goalInput").value, 10);
  const max = hintKey === "typecpm" ? 2000 : mode === "lines" ? 10000 : mode === "haiku" ? 1000 : mode === "type" ? 250 : 100000;
  if (!Number.isFinite(goal) || goal < 1 || goal > max) {
    const unitLabel = isFr() ? (hint.labelFr || hint.label) : hint.label;
    toast(L(`Enter a goal between 1 and ${max} ${unitLabel}.`, `Entrez un objectif entre 1 et ${max} ${unitLabel}.`));
    $("goalInput").focus();
    return;
  }
  const text = editor.value || state.text || "";
  const typeTarget = mode === "type" ? text.replace(/\s+$/, "") : "";
  if (mode === "type" && !typeTarget.trim()) {
    toast(L("Paste or import the text to type first — then Fight!", "Collez ou importez d’abord le texte à taper — puis Combattre !"));
    return;
  }
  const traitActive = heroTraitActive(hero);
  let fightText = text;
  if (traitActive === "binaryTransform") {
    const ok = confirm(L("G.L.A.D.O.S. will convert your text to binary now. Download or save your text first if you want to keep the original! Continue?", "G.L.A.D.O.S. va convertir votre texte en binaire. Tél\u00e9chargez ou sauvez votre texte d'abord si vous voulez garder l'original ! Continuer ?"));
    if (!ok) return;
    fightText = binaryEncode(text);
    toast(L("Text converted to binary. Machine code engaged.", "Texte converti en binaire. Code machine engag\u00e9."));
  }
  const fightTypeTarget = traitActive === "morseTransform" ? morseEncode(typeTarget) : typeTarget;
  const hpCap = hpCapForTrait(traitActive);
  state.session = {
    heroId: hero.id,
    monsterId: monster.id,
    mode,
    goal,
    baseline: (mode === "edit" || mode === "censor") ? fightText : fightTypeTarget,
    baselineCount: baselineCountFor(mode === "type" ? text : fightText, mode),
    textLength: fightTypeTarget.length,
    activeMs: 0, clockStarted: false, correctNow: 0,
    keyCorrect: 0, keyWrong: 0, corrections: 0,
    progress: traitActive === "headstart10" ? Math.floor(goal * 0.1) : 0,
    bonusProgress: traitActive === "headstart10" ? Math.floor(goal * 0.1) : 0,
    heroHp: hpCap,
    hpCap,
    trait: traitActive,
    typeKind: hintKey === "typecpm" ? "cpm" : "wpm",
    revives: 0, rebootUsed: false,
    phase: "fighting",
    paused: false,
    acknowledged: false,
    syllableOverrides: {},
  };
  state.text = mode === "type" ? "" : fightText; // typing starts from a blank page
  editor.style.opacity = "1";
  // The setup screen shares the fight editor's text; keep them in sync.
  saveNow();
  showFight();
  saveSoon();
}

export function abandonToSetup(clearText) {
  state.session = null;
  S.setupImportName = "";
  if (clearText) { state.text = ""; editor.value = ""; }
  else state.text = editor.value;
  S.paused = false;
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
    const prev = S.lastEditorValue;
    const grew = editor.value.length - prev.length;
    const isPaste = inputType === "insertFromPaste" || inputType === "insertFromDrop" || grew > 1;
    if (isPaste && sessionTrait(s0) !== "pasteAllow") {
      editor.value = prev;
      state.text = editor.value;
      toast(L("Paste disabled — type it yourself!", "Coller est désactivé — tapez-le vous-même !"));
      return;
    }
    if (inputType.startsWith("delete")) {
      s0.corrections = (s0.corrections || 0) + 1;
      if (sessionTrait(s0) === "correctionHeal") heal(1);
    } else if (inputType.startsWith("insert")) {
      const inserted = e.data || editor.value.slice(prev.length);
      let pos = editor.selectionStart - inserted.length;
      if (!(pos >= 0)) pos = prev.length;
      const baseText = s0.baseline || "";
      const gainedGround = typeAlignPrefix(editor.value, baseText).target > typeAlignPrefix(prev, baseText).target;
      for (let j = 0; j < inserted.length; j++) {
        if (gainedGround) {
          s0.keyCorrect = (s0.keyCorrect || 0) + 1;
          if (sessionTrait(s0) === "sentenceHeal" && /[.!?]/.test(inserted[j])) heal(6);
        } else {
          const tp = typeTypedToTargetPos(editor.value, baseText, pos + j);
          if (typeCharsMatch(inserted[j], baseText[tp])) {
            s0.keyCorrect = (s0.keyCorrect || 0) + 1;
            if (sessionTrait(s0) === "sentenceHeal" && /[.!?]/.test(inserted[j])) heal(6);
          } else s0.keyWrong = (s0.keyWrong || 0) + 1;
        }
      }
    }
    S.lastTypeAt = Date.now();
    pumpClock(Date.now());
  } else {
    const isInsert = inputType.startsWith("insert") || inputType === "";
    const trait0 = sessionTrait(s0);
    if (isInsert) {
      S.lastTypeAt = Date.now();
      if (!s0 || s0.mode !== "censor") heal(trait0 === "regen2" ? 2 : 1); // Censor: typing never heals — only deleting does
      if (s0 && s0.mode === "lines" && (trait0 === "stanzaBonus" || trait0 === "dashDouble")) {
        const insertedText = e.data || editor.value.slice(S.lastEditorValue.length);
        if (insertedText.includes("\n")) {
          const completed = insertedText.split("\n").slice(0, -1);
          for (const seg of completed) {
            s0.linesCompleted = (s0.linesCompleted || 0) + 1;
            if (trait0 === "stanzaBonus" && s0.linesCompleted % 4 === 0) s0.bonusProgress = (s0.bonusProgress || 0) + 1;
            if (trait0 === "dashDouble" && /\u2014|--/.test(seg)) s0.bonusProgress = (s0.bonusProgress || 0) + 1;
          }
        }
      }
    } else if (inputType.startsWith("delete")) {
      if (s0 && s0.mode === "censor") heal(Math.max(1, S.lastEditorValue.length - editor.value.length)); // Guillotine: +1 HP per deleted character
      else if (trait0 === "bothWaysHeal") heal(1);
    } else if (inputType.startsWith("history")) {
      S.lastTypeAt = Date.now();
    }
  }
  S.lastEditorValue = editor.value;
  state.text = editor.value;
  updateProgressFromText();
  scheduleSyllableRender();
  scheduleDiffRender();
  saveSoon();
});

/* ------------------------------- toolbar / drawers ------------------------------- */

