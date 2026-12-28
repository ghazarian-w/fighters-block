/**
 * state.js — the single mutable save-state object.
 *
 * Loaded once from store.js (which owns the localStorage format and
 * the legacy migration). Every module imports this same object and
 * mutates its properties; the reference itself never changes.
 */
import { load } from "./store.js";

export const state = load();
