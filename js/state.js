/**
 * state.js — the single mutable save-state object, plus shared scalars.
 *
 * `state` is loaded once from store.js (which owns the localStorage
 * format and the legacy migration). Every module imports this same
 * object and mutates its properties; the reference never changes.
 *
 * `S` gathers the scalars that used to be module-private `let`s in
 * app.js (selections, timers, pause flag, import status, …) so that
 * setup/fight modules can share them without cycles. Same rule:
 * mutate properties, never the object.
 */
import { load } from "./store.js";
import { HERO_GRID, MONSTER_GRID } from "./data.js";

export const state = load();

export const S = {
  selectedTrack: "prose",
  selectedHeroId: "red",
  selectedMonsterId: MONSTER_GRID[0].id,
  selectedHeroSlot: HERO_GRID["prose"][0],
  selectedMonsterSlot: MONSTER_GRID[0],
  goalDirty: false,
  paused: false,
  tickTimer: null,
  attackSwapTimer: null,
  magicHideTimer: null,
  magicCounter: 0,
  lastTypeAt: Date.now(),
  lastEditorValue: "",
  lastClockAt: null,
  setupImportName: "",
};
