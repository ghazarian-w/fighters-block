import { GOAL_HINTS, HEROES, TRACK_UNLOCK_TOTALS, heroById, heroMode, trackHeroes } from "./data.js";
import { session, typeCpm, typeWpmRounded } from "./fight.js";
import { state } from "./state.js";
import { expToLevel } from "./text.js";

/**
 * progression.js — hero levels/EXP, unlocks, traits and goal hints.
 * Pure readers of `state` (plus data/text helpers); no DOM.
 */
export function expOf(heroId) { return state.fighters[heroId]?.exp || 0; }
export function levelOf(heroId) { return expToLevel(expOf(heroId)); }

/* Hero traits: snapshot into the session at Fight! so mid-fight level changes
 * (there are none until a win) and old resumed saves behave sensibly. */
export function heroTraitActive(hero) {
  if (!hero || !hero.trait) return null;
  return levelOf(hero.id) >= (hero.traitLevel || 1) ? hero.trait : null;
}
export function sessionTrait(s) {
  if (!s) return null;
  if ("trait" in s) return s.trait || null;
  const h = heroById(s.heroId);
  return h ? heroTraitActive(h) : null;
}
export function hpCapForTrait(trait) {
  return trait === "vitality125" ? 125 : trait === "vitality150" ? 150 : 100;
}
export function sessionHpCap(s) { return (s && s.hpCap) || 100; }
export function goalHintKeyForHero(hero) {
  const m = heroMode(hero);
  return m === "type" && hero && hero.trait === "cpmMode" ? "typecpm" : m;
}
export function goalHintForHero(hero) { return GOAL_HINTS[goalHintKeyForHero(hero)] || GOAL_HINTS.words; }
export function typePaceRounded(s) {
  return s && s.typeKind === "cpm" ? Math.round(typeCpm(s)) : typeWpmRounded(s);
}

export function unlockedHeroIds(track) {
  const ids = new Set();
  let total = 0;
  trackHeroes(track).forEach((h, i) => {
    const need = i < 2 ? 0 : (TRACK_UNLOCK_TOTALS[i] || 0);
    if (total >= need || expOf(h.id) > 0) { // EXP > 0: grandfathered from the old unlock system
      ids.add(h.id);
      total += levelOf(h.id);
    }
  });
  return ids;
}

export function totalLevelOf(track) {
  const ids = unlockedHeroIds(track);
  return HEROES.filter((h) => ids.has(h.id)).reduce((sum, h) => sum + levelOf(h.id), 0);
}

export function heroUnlocked(hero) {
  if (!hero || hero.locked) return false;
  return unlockedHeroIds(hero.track).has(hero.id);
}

export function monsterUnlocked(monster) {
  if (!monster || monster.locked) return false;
  return state.wins >= (monster.winsToUnlock || 0);
}

/* ------------------------------- pause / focus ------------------------------- */

