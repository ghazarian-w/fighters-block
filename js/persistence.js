/**
 * persistence.js — saving the state object to localStorage.
 *
 * One debounced writer (doSave via saveSoon/saveNow) guards two
 * hazards: Erase-all latches `wiped` so beforeunload cannot resurrect
 * the old state, and a save that was cleared underneath an open tab
 * (site data cleared, or Erase in another tab) latches it too. The
 * UI layer registers onSaveFailure() to warn the player once when a
 * write fails (storage full/blocked).
 */
import { state } from "./state.js";
import { save, saveExists } from "./store.js";

let saveTimer = null;
let wiped = false; // after Erase: never save again (beforeunload would resurrect the old state)
let hadSaveAtLoad = saveExists(); // did a save exist when this tab loaded? (cleared-storage guard in doSave)
let saveWarned = false; // warn once per success-reset when a save fails
let failureHandler = null;

export function onSaveFailure(fn) { failureHandler = fn; }
export function markWiped() { wiped = true; clearTimeout(saveTimer); }

export function doSave() {
  if (wiped) return;
  clearTimeout(saveTimer);
  // Storage cleared underneath this open tab (site data cleared, or Erase
  // in another tab): never resurrect the save from memory.
  if (hadSaveAtLoad && !saveExists()) { wiped = true; return; }
  if (save(state)) {
    hadSaveAtLoad = true;
    saveWarned = false;
  } else if (!saveWarned) {
    saveWarned = true;
    if (failureHandler) failureHandler();
  }
}
export function saveSoon() {
  if (wiped) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(doSave, 250);
}
export function saveNow() { doSave(); }
