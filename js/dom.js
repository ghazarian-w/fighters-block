/**
 * dom.js — shared DOM handles/helpers.
 * Module scripts are deferred, so the DOM is ready at evaluation time.
 */
export const $ = (id) => document.getElementById(id);
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const editor = document.getElementById("editor");
