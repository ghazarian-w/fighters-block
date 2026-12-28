import { ATTACK_OPTIONS, FONT_OPTIONS, HERO_GRID, MONSTER_GRID, SIZE_OPTIONS, SPEED_OPTIONS, heroById, heroMode } from "./data.js";
import { $, editor } from "./dom.js";
import { abandonToSetup, autoPause, baselineCountFor, refreshModePanels, scheduleDiffRender, scheduleSyllableRender, scheduleTick, session, setEditorPlaceholder, showCriticBubble, showFight, startFight, syncTypeBackdropScroll, toggleFocusMode, togglePause, updateHud, updatePauseBtn, updateProgressFromText } from "./fight.js";
import { L, getLang, isFr, setLangCode } from "./i18n.js";
import { markWiped, onSaveFailure, saveNow, saveSoon } from "./persistence.js";
import { heroUnlocked, sessionHpCap } from "./progression.js";
import { applySettings, closeDrawers, fillSelect, initSettingsControls, renderMonsterDetail, renderPlayerDrawer, renderSetup, syncSetupImportPanel, themeOptions, toggleDrawer } from "./setup.js";
import { S, state } from "./state.js";
import { save, storageAvailable, wipe } from "./store.js";
import { toast } from "./toast.js";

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





onSaveFailure(() => toast(L("Warning: your progress could not be saved (browser storage is full or blocked) — download a backup of your text soon!", "Attention : votre progression n'a pas pu être enregistrée (stockage plein ou bloqué) — téléchargez bientôt une sauvegarde de votre texte !"), 8000));

function applyLang() {
  document.documentElement.lang = getLang();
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
  setLangCode(l === "fr" ? "fr" : "en");
  state.settings.lang = getLang();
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
    ? L(`Saved your text as ${name}. Fight S.paused — Resume with Ctrl+Alt+P.`, `Texte enregistré sous ${name}. Combat en pause — Reprendre avec Ctrl+Alt+P.`)
    : L("Saved your text as " + name, "Texte enregistré sous " + name));
}

async function copyContactEmail() {
  const email = "neutral@lvswgh.be";
  const done = () => toast(L(`Email address copied: ${email}`, `Adresse email copiée : ${email}`));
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
    toast(L(`Copy this email address: ${email}`, `Copiez cette adresse email : ${email}`), 6000);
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
    S.lastEditorValue = text;
    S.setupImportName = options.fileName || "";
    if (S.selectedTrack === "typing") renderMonsterDetail();
    if (S.setupImportName === "__clipboard__") {
      const pasteBox = $("setupPasteInput");
      if (pasteBox) { pasteBox.value = ""; pasteBox.hidden = true; }
      const pasteNote = $("setupPasteNote");
      if (pasteNote) pasteNote.hidden = true;
    }
    syncSetupImportPanel();
    saveNow();
    toast(S.selectedTrack === "typing"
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
    if (s.mode === "edit" || s.mode === "censor") {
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
      if (s.mode === "edit" || s.mode === "censor") { s.phase = "fighting"; s.heroHp = sessionHpCap(s); s.progress = 0; }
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
  setInterval(showCriticBubble, 7000);

  document.querySelectorAll(".track-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      S.selectedTrack = tab.dataset.track;
      const first = HERO_GRID[S.selectedTrack].find((h) => heroUnlocked(h));
      if (first) { S.selectedHeroId = first.id; S.selectedHeroSlot = first; }
      S.goalDirty = false;
      renderSetup();
    });
  });

  $("goalInput").addEventListener("input", () => {
    S.goalDirty = true;
    if (heroMode(heroById(S.selectedHeroId)) === "type") renderMonsterDetail();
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
      markWiped();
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
    else { S.lastTypeAt = Date.now(); scheduleTick(); }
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
    S.selectedHeroId = s.heroId;
    S.selectedMonsterId = s.monsterId;
    S.selectedTrack = (heroById(s.heroId) || {}).track || "prose";
    S.selectedHeroSlot = HERO_GRID[S.selectedTrack].find((h) => h.id === s.heroId) || S.selectedHeroSlot;
    S.selectedMonsterSlot = MONSTER_GRID.find((m) => m.id === s.monsterId) || S.selectedMonsterSlot;
    showFight();
  } else {
    renderSetup();
    if (!editor.value && state.text) editor.value = state.text;
  }
}

init();
